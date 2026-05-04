-- Clearer copy: farmer sees only sale + confirm; buyer sees success only after farmer confirms (DB trigger).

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
    'Your product was purchased',
    'A buyer ordered your product. Confirm the order in Buyer tools — the buyer will see Successful in My Orders only after you confirm.',
    '/farmer-dashboard',
    jsonb_build_object('order_id', v_order_id, 'farmer_id', NEW.farmer_id)
  );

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
  IF COALESCE(OLD.status, '') <> COALESCE(NEW.status, '') AND NEW.status = 'confirmed' THEN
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
