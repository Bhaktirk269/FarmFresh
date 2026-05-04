-- Notifications when payment/advance is completed and when orders are confirmed.
-- Requires: public.notifications + public.create_notification already created (see 20260420000000_notifications_order_messages.sql)

-- 1) Buyer notification: advance_paid flips from false -> true
CREATE OR REPLACE FUNCTION public.notify_buyer_advance_paid()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(OLD.advance_paid, false) = false AND COALESCE(NEW.advance_paid, false) = true THEN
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

DROP TRIGGER IF EXISTS trg_notify_buyer_advance_paid ON public.orders;
CREATE TRIGGER trg_notify_buyer_advance_paid
  AFTER UPDATE OF advance_paid ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_buyer_advance_paid();

-- 2) Buyer notification: status becomes confirmed
CREATE OR REPLACE FUNCTION public.notify_buyer_order_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(OLD.status, '') <> COALESCE(NEW.status, '') AND NEW.status = 'confirmed' THEN
    PERFORM public.create_notification(
      NEW.consumer_id,
      'order_confirmed_buyer',
      'Order confirmed',
      'Your order was confirmed by the farmer. You can proceed to collect the product.',
      '/consumer-dashboard',
      jsonb_build_object('order_id', NEW.id)
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_buyer_order_confirmed ON public.orders;
CREATE TRIGGER trg_notify_buyer_order_confirmed
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_buyer_order_confirmed();

-- 3) Farmer notification: status becomes confirmed (notify all farmers involved in the order)
CREATE OR REPLACE FUNCTION public.notify_farmers_order_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
BEGIN
  IF COALESCE(OLD.status, '') <> COALESCE(NEW.status, '') AND NEW.status = 'confirmed' THEN
    FOR r IN
      SELECT DISTINCT f.user_id AS farmer_user_id, oi.farmer_id
      FROM public.order_items oi
      JOIN public.farmers f ON f.id = oi.farmer_id
      WHERE oi.order_id = NEW.id
    LOOP
      PERFORM public.create_notification(
        r.farmer_user_id,
        'order_confirmed_farmer',
        'Order marked successful',
        'You confirmed an order. The buyer can now see it as Successful.',
        '/farmer-dashboard',
        jsonb_build_object('order_id', NEW.id, 'farmer_id', r.farmer_id)
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_farmers_order_confirmed ON public.orders;
CREATE TRIGGER trg_notify_farmers_order_confirmed
  AFTER UPDATE OF status ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_farmers_order_confirmed();

