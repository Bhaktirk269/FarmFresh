-- Allow a courier/carrier to update shipment status via a secret token link.
-- This is intentionally separate from auth roles: whoever has the token can update *only* that shipment row.

ALTER TABLE public.order_shipments
  ADD COLUMN IF NOT EXISTS carrier_update_token UUID DEFAULT gen_random_uuid();

UPDATE public.order_shipments
SET carrier_update_token = gen_random_uuid()
WHERE carrier_update_token IS NULL;

ALTER TABLE public.order_shipments
  ALTER COLUMN carrier_update_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS order_shipments_carrier_update_token_key
  ON public.order_shipments (carrier_update_token);

-- Public read of minimal shipment info by token (no order address leakage).
CREATE OR REPLACE FUNCTION public.get_carrier_shipment_public(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  os RECORD;
BEGIN
  SELECT
    id,
    order_id,
    carrier,
    tracking_number,
    tracking_url,
    status,
    sla_promised_at,
    last_note,
    updated_at
  INTO os
  FROM public.order_shipments
  WHERE carrier_update_token = p_token
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'shipment', jsonb_build_object(
      'id', os.id,
      'order_id', os.order_id,
      'carrier', os.carrier,
      'tracking_number', os.tracking_number,
      'tracking_url', os.tracking_url,
      'status', os.status,
      'sla_promised_at', os.sla_promised_at,
      'last_note', os.last_note,
      'updated_at', os.updated_at
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_carrier_shipment_public(UUID) TO anon;
GRANT EXECUTE ON FUNCTION public.get_carrier_shipment_public(UUID) TO authenticated;

-- Public update of shipment status by token.
CREATE OR REPLACE FUNCTION public.carrier_update_shipment_by_token(
  p_token UUID,
  p_status TEXT,
  p_last_note TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_id UUID;
  v_status TEXT;
BEGIN
  v_status := COALESCE(NULLIF(trim(p_status), ''), '');
  IF v_status = '' THEN
    RAISE EXCEPTION 'Status required';
  END IF;

  SELECT order_id INTO v_order_id
  FROM public.order_shipments
  WHERE carrier_update_token = p_token
  LIMIT 1;

  IF v_order_id IS NULL THEN
    RAISE EXCEPTION 'Invalid token';
  END IF;

  UPDATE public.order_shipments
  SET
    status = v_status,
    last_note = NULLIF(trim(COALESCE(p_last_note, '')), ''),
    updated_at = now()
  WHERE carrier_update_token = p_token;

  -- Keep order status in sync with shipment progression
  IF v_status IN ('picked_up', 'in_transit', 'out_for_delivery', 'delivered') THEN
    UPDATE public.orders
    SET status = 'shipped'
    WHERE id = v_order_id AND status IN ('pending', 'confirmed', 'shipped');
  END IF;

  IF v_status = 'delivered' THEN
    UPDATE public.orders
    SET status = 'delivered'
    WHERE id = v_order_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.carrier_update_shipment_by_token(UUID, TEXT, TEXT) TO anon;
GRANT EXECUTE ON FUNCTION public.carrier_update_shipment_by_token(UUID, TEXT, TEXT) TO authenticated;

