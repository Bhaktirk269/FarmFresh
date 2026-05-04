-- Farmer "order confirmed" alerts: notify only the authenticated farmer who confirmed (auth.uid()),
-- not every farmers row tied to the order. Fallback when auth.uid() is null (e.g. service role) keeps previous behavior.

CREATE OR REPLACE FUNCTION public.notify_farmers_order_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  v_actor UUID;
BEGIN
  IF COALESCE(OLD.status, '') = COALESCE(NEW.status, '') OR NEW.status IS DISTINCT FROM 'confirmed' THEN
    RETURN NEW;
  END IF;

  v_actor := auth.uid();

  IF v_actor IS NOT NULL THEN
    FOR r IN
      SELECT oi.farmer_id
      FROM public.order_items oi
      INNER JOIN public.farmers f ON f.id = oi.farmer_id AND f.user_id = v_actor
      WHERE oi.order_id = NEW.id
    LOOP
      PERFORM public.create_notification(
        v_actor,
        'order_confirmed_farmer',
        'Order marked successful',
        'You confirmed an order. The buyer can now see it as Successful.',
        '/farmer-dashboard',
        jsonb_build_object('order_id', NEW.id::text, 'farmer_id', r.farmer_id::text)
      );
    END LOOP;
  ELSE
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
        jsonb_build_object('order_id', NEW.id::text, 'farmer_id', r.farmer_id::text)
      );
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;
