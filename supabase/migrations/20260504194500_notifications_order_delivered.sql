-- In-app notifications when an order is marked delivered (buyer + farmers on the order).
-- Guest orders (consumer_id IS NULL) skip buyer notification — no auth user to attach to.

CREATE OR REPLACE FUNCTION public.notify_buyer_order_delivered()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.consumer_id IS NOT NULL
     AND COALESCE(OLD.status, '') <> COALESCE(NEW.status, '')
     AND NEW.status = 'delivered' THEN
    PERFORM public.create_notification(
      NEW.consumer_id,
      'order_delivered_buyer',
      'Order delivered',
      'Your order was delivered. Thank you for shopping with FarmFresh.',
      '/consumer-dashboard/messages',
      jsonb_build_object('order_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_buyer_order_delivered ON public.orders;
CREATE TRIGGER trg_notify_buyer_order_delivered
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_buyer_order_delivered();

CREATE OR REPLACE FUNCTION public.notify_farmers_order_delivered()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
BEGIN
  IF COALESCE(OLD.status, '') <> COALESCE(NEW.status, '')
     AND NEW.status = 'delivered' THEN
    FOR r IN
      SELECT DISTINCT f.user_id AS farmer_user_id, oi.farmer_id
      FROM public.order_items oi
      JOIN public.farmers f ON f.id = oi.farmer_id
      WHERE oi.order_id = NEW.id
    LOOP
      PERFORM public.create_notification(
        r.farmer_user_id,
        'order_delivered_farmer',
        'Order delivered',
        'An order with your product(s) was marked delivered. Your sale is complete.',
        '/farmer-dashboard',
        jsonb_build_object('order_id', NEW.id, 'farmer_id', r.farmer_id)
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_farmers_order_delivered ON public.orders;
CREATE TRIGGER trg_notify_farmers_order_delivered
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_farmers_order_delivered();
