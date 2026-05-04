-- Refund requests (buyer-side)
-- Buyer requests refund for a specific order item; status is handled by admin/support (or farmer in future).

CREATE TABLE IF NOT EXISTS public.refund_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE NOT NULL,
  order_item_id UUID REFERENCES public.order_items(id) ON DELETE CASCADE NOT NULL,
  consumer_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  farmer_id UUID REFERENCES public.farmers(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'processed')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (order_item_id)
);

-- updated_at trigger (re-use update_updated_at from earlier migrations)
DROP TRIGGER IF EXISTS update_refund_requests_updated_at ON public.refund_requests;
CREATE TRIGGER update_refund_requests_updated_at
  BEFORE UPDATE ON public.refund_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

ALTER TABLE public.refund_requests ENABLE ROW LEVEL SECURITY;

-- Buyer can see/create their own refund requests
DROP POLICY IF EXISTS "Consumers can select own refunds" ON public.refund_requests;
CREATE POLICY "Consumers can select own refunds" ON public.refund_requests
  FOR SELECT USING (auth.uid() = consumer_id);

DROP POLICY IF EXISTS "Consumers can insert own refunds" ON public.refund_requests;
CREATE POLICY "Consumers can insert own refunds" ON public.refund_requests
  FOR INSERT WITH CHECK (auth.uid() = consumer_id);

-- Optional: allow buyer to update only while pending (e.g., fix reason text)
DROP POLICY IF EXISTS "Consumers can update pending refunds" ON public.refund_requests;
CREATE POLICY "Consumers can update pending refunds" ON public.refund_requests
  FOR UPDATE USING (auth.uid() = consumer_id AND status = 'pending')
  WITH CHECK (auth.uid() = consumer_id AND status = 'pending');

-- Farmers can view refunds for their products (useful for farmer dashboard)
DROP POLICY IF EXISTS "Farmers can view refunds for their items" ON public.refund_requests;
CREATE POLICY "Farmers can view refunds for their items" ON public.refund_requests
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM public.order_items oi
      JOIN public.farmers f ON f.id = oi.farmer_id AND f.user_id = auth.uid()
      WHERE oi.id = refund_requests.order_item_id
    )
  );

