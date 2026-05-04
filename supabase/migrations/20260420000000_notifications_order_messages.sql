-- In-app notifications for buyer + farmer (order placed, status updates, etc.)
-- Run in Supabase SQL Editor or via migrations.

-- 1) Notifications table
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  link TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_recipient_created_at_idx
  ON public.notifications (recipient_user_id, created_at DESC);

-- Prevent duplicates from order_items trigger (one per farmer per order for a given type)
CREATE UNIQUE INDEX IF NOT EXISTS notifications_order_farmer_unique
  ON public.notifications (
    recipient_user_id,
    type,
    (metadata->>'order_id'),
    (metadata->>'farmer_id')
  )
  WHERE metadata ? 'order_id';

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- RLS: recipients can read their notifications
DROP POLICY IF EXISTS "Recipients can read notifications" ON public.notifications;
CREATE POLICY "Recipients can read notifications"
  ON public.notifications
  FOR SELECT
  USING (auth.uid() = recipient_user_id);

-- RLS: recipients can mark as read/unread (update read_at)
DROP POLICY IF EXISTS "Recipients can update own notifications" ON public.notifications;
CREATE POLICY "Recipients can update own notifications"
  ON public.notifications
  FOR UPDATE
  USING (auth.uid() = recipient_user_id)
  WITH CHECK (auth.uid() = recipient_user_id);

-- 2) Security definer helper to insert notifications (so triggers can write even with RLS on)
CREATE OR REPLACE FUNCTION public.create_notification(
  p_recipient_user_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_body TEXT,
  p_link TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.notifications (recipient_user_id, type, title, body, link, metadata)
  VALUES (p_recipient_user_id, p_type, p_title, p_body, p_link, COALESCE(p_metadata, '{}'::jsonb))
  ON CONFLICT DO NOTHING
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- 3) Trigger: when order is created, notify buyer
CREATE OR REPLACE FUNCTION public.notify_buyer_order_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.create_notification(
    NEW.consumer_id,
    'order_created_buyer',
    'Order placed successfully',
    'Your order has been placed successfully. You can track it in My Orders.',
    '/consumer-dashboard',
    jsonb_build_object('order_id', NEW.id)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_buyer_order_created ON public.orders;
CREATE TRIGGER trg_notify_buyer_order_created
  AFTER INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_buyer_order_created();

-- 4) Trigger: when order item is added, notify the farmer who owns that line item
CREATE OR REPLACE FUNCTION public.notify_farmer_order_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_farmer_user_id UUID;
  v_order_id UUID;
BEGIN
  -- Resolve farmer's auth user id
  SELECT user_id INTO v_farmer_user_id
  FROM public.farmers
  WHERE id = NEW.farmer_id;

  IF v_farmer_user_id IS NULL THEN
    RETURN NEW;
  END IF;

  v_order_id := NEW.order_id;

  PERFORM public.create_notification(
    v_farmer_user_id,
    'order_created_farmer',
    'New order received',
    'A buyer ordered your product. Open Buyer orders to confirm and fulfill it.',
    '/farmer-dashboard',
    jsonb_build_object('order_id', v_order_id, 'farmer_id', NEW.farmer_id)
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_farmer_order_created ON public.order_items;
CREATE TRIGGER trg_notify_farmer_order_created
  AFTER INSERT ON public.order_items
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_farmer_order_created();

