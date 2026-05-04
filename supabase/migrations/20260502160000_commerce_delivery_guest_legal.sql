-- Saved addresses, guest checkout columns, courier/shipment tracking, public guest order lookup,
-- farmer shipment RPC, and notification triggers safe when consumer_id is NULL (guest orders).

-- ─── Saved delivery addresses (logged-in buyers) ─────────────────────────────
CREATE TABLE IF NOT EXISTS public.saved_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL DEFAULT 'Home',
  recipient_name TEXT,
  line1 TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  pincode TEXT NOT NULL,
  phone TEXT,
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS saved_addresses_user_id_idx ON public.saved_addresses (user_id);

ALTER TABLE public.saved_addresses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own saved addresses" ON public.saved_addresses;
CREATE POLICY "Users manage own saved addresses"
  ON public.saved_addresses
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ─── Guest checkout + secure link token on orders ───────────────────────────
ALTER TABLE public.orders
  ALTER COLUMN consumer_id DROP NOT NULL;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS guest_email TEXT,
  ADD COLUMN IF NOT EXISTS guest_name TEXT,
  ADD COLUMN IF NOT EXISTS guest_phone TEXT;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS access_token UUID DEFAULT gen_random_uuid();

UPDATE public.orders SET access_token = gen_random_uuid() WHERE access_token IS NULL;

ALTER TABLE public.orders
  ALTER COLUMN access_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_access_token_key ON public.orders (access_token);

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_buyer_identity_chk;
ALTER TABLE public.orders ADD CONSTRAINT orders_buyer_identity_chk CHECK (
  (consumer_id IS NOT NULL AND guest_email IS NULL)
  OR
  (consumer_id IS NULL AND guest_email IS NOT NULL AND length(trim(guest_email)) > 0)
);

COMMENT ON COLUMN public.orders.guest_email IS 'Set for guest checkout; consumer_id is NULL.';
COMMENT ON COLUMN public.orders.access_token IS 'Secret token for guest order confirmation / tracking link.';

-- ─── Courier / tracking (one row per order; farmer maintains) ───────────────
CREATE TABLE IF NOT EXISTS public.order_shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  carrier TEXT,
  tracking_number TEXT,
  tracking_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'booking', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'exception')),
  sla_promised_at TIMESTAMPTZ,
  last_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (order_id)
);

DROP TRIGGER IF EXISTS update_order_shipments_updated_at ON public.order_shipments;
CREATE TRIGGER update_order_shipments_updated_at
  BEFORE UPDATE ON public.order_shipments
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

ALTER TABLE public.order_shipments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Consumers read shipment for own order" ON public.order_shipments;
CREATE POLICY "Consumers read shipment for own order"
  ON public.order_shipments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_shipments.order_id AND o.consumer_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Farmers read shipment for their orders" ON public.order_shipments;
CREATE POLICY "Farmers read shipment for their orders"
  ON public.order_shipments
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.order_items oi
      JOIN public.farmers f ON f.id = oi.farmer_id AND f.user_id = auth.uid()
      WHERE oi.order_id = order_shipments.order_id
    )
  );

-- ─── RPC: farmer creates/updates shipment + can move order to shipped ───────
CREATE OR REPLACE FUNCTION public.farmer_upsert_order_shipment(
  p_order_id UUID,
  p_carrier TEXT DEFAULT NULL,
  p_tracking_number TEXT DEFAULT NULL,
  p_tracking_url TEXT DEFAULT NULL,
  p_status TEXT DEFAULT 'booking',
  p_sla_promised_at TIMESTAMPTZ DEFAULT NULL,
  p_last_note TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  my_farmer_ids UUID[];
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT array_agg(id) INTO my_farmer_ids
  FROM public.farmers
  WHERE user_id = auth.uid();

  IF my_farmer_ids IS NULL OR array_length(my_farmer_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.order_items oi
    WHERE oi.order_id = p_order_id AND oi.farmer_id = ANY(my_farmer_ids)
  ) THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  INSERT INTO public.order_shipments (
    order_id, carrier, tracking_number, tracking_url, status, sla_promised_at, last_note
  )
  VALUES (
    p_order_id,
    NULLIF(trim(COALESCE(p_carrier, '')), ''),
    NULLIF(trim(COALESCE(p_tracking_number, '')), ''),
    NULLIF(trim(COALESCE(p_tracking_url, '')), ''),
    COALESCE(NULLIF(trim(p_status), ''), 'booking'),
    p_sla_promised_at,
    NULLIF(trim(COALESCE(p_last_note, '')), '')
  )
  ON CONFLICT (order_id) DO UPDATE SET
    carrier = COALESCE(EXCLUDED.carrier, public.order_shipments.carrier),
    tracking_number = COALESCE(EXCLUDED.tracking_number, public.order_shipments.tracking_number),
    tracking_url = COALESCE(EXCLUDED.tracking_url, public.order_shipments.tracking_url),
    status = EXCLUDED.status,
    sla_promised_at = COALESCE(EXCLUDED.sla_promised_at, public.order_shipments.sla_promised_at),
    last_note = COALESCE(EXCLUDED.last_note, public.order_shipments.last_note),
    updated_at = now();

  IF p_status IN ('picked_up', 'in_transit', 'out_for_delivery', 'delivered') THEN
    UPDATE public.orders
    SET status = 'shipped'
    WHERE id = p_order_id AND status IN ('pending', 'confirmed', 'shipped');
  END IF;

  IF p_status = 'delivered' THEN
    UPDATE public.orders
    SET status = 'delivered'
    WHERE id = p_order_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.farmer_upsert_order_shipment(UUID, TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, TEXT) TO authenticated;

-- ─── RPC: guest order summary (token proves access; strips token from payload) ─
CREATE OR REPLACE FUNCTION public.get_guest_order_public(p_order_id UUID, p_access_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  o RECORD;
  items JSONB;
  ship JSONB;
  fr RECORD;
BEGIN
  SELECT * INTO o
  FROM public.orders
  WHERE id = p_order_id AND access_token = p_access_token AND consumer_id IS NULL;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', oi.id,
        'product_id', oi.product_id,
        'product_name', oi.product_name,
        'quantity', oi.quantity,
        'unit_price', oi.unit_price,
        'farmer_id', oi.farmer_id
      ) ORDER BY oi.created_at
    ),
    '[]'::jsonb
  )
  INTO items
  FROM public.order_items oi
  WHERE oi.order_id = p_order_id;

  SELECT to_jsonb(os) INTO ship
  FROM public.order_shipments os
  WHERE os.order_id = p_order_id
  LIMIT 1;

  SELECT f.full_name, f.gst_number, f.address INTO fr
  FROM public.farmers f
  WHERE f.id = (SELECT oi.farmer_id FROM public.order_items oi WHERE oi.order_id = p_order_id LIMIT 1);

  RETURN jsonb_build_object(
    'order', jsonb_build_object(
      'id', o.id,
      'status', o.status,
      'total_amount', o.total_amount,
      'advance_paid', o.advance_paid,
      'delivery_address', o.delivery_address,
      'delivery_city', o.delivery_city,
      'delivery_state', o.delivery_state,
      'delivery_pincode', o.delivery_pincode,
      'guest_email', o.guest_email,
      'guest_name', o.guest_name,
      'guest_phone', o.guest_phone,
      'created_at', o.created_at
    ),
    'items', items,
    'shipment', ship,
    'seller', CASE
      WHEN fr.full_name IS NOT NULL THEN jsonb_build_object(
        'full_name', fr.full_name,
        'gst_number', fr.gst_number,
        'address', fr.address
      )
      ELSE NULL
    END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_guest_order_public(UUID, UUID) TO anon;
GRANT EXECUTE ON FUNCTION public.get_guest_order_public(UUID, UUID) TO authenticated;

-- ─── Notifications: skip in-app buyer row when guest (no auth user) ────────
CREATE OR REPLACE FUNCTION public.notify_buyer_order_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.consumer_id IS NOT NULL THEN
    PERFORM public.create_notification(
      NEW.consumer_id,
      'order_created_buyer',
      'Order placed successfully',
      'Your order has been placed successfully. You can track it in My Orders.',
      '/consumer-dashboard',
      jsonb_build_object('order_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_buyer_advance_paid()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.consumer_id IS NOT NULL
     AND COALESCE(OLD.advance_paid, false) = false
     AND COALESCE(NEW.advance_paid, false) = true THEN
    PERFORM public.create_notification(
      NEW.consumer_id,
      'order_advance_paid_buyer',
      'Payment received',
      'Your advance payment was received. The farmer will confirm your order after verifying.',
      '/consumer-dashboard',
      jsonb_build_object('order_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_buyer_order_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.consumer_id IS NOT NULL
     AND COALESCE(OLD.status, '') <> COALESCE(NEW.status, '')
     AND NEW.status = 'confirmed' THEN
    PERFORM public.create_notification(
      NEW.consumer_id,
      'order_confirmed_buyer',
      'Order successful',
      'The farmer confirmed your order. You can proceed to collect your product.',
      '/consumer-dashboard',
      jsonb_build_object('order_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$$;
