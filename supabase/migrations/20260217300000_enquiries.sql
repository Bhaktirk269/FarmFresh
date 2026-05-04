-- Enquiries from buyers (Send Enquiry on product cards)
CREATE TABLE IF NOT EXISTS public.enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID REFERENCES public.products(id) ON DELETE CASCADE NOT NULL,
  farmer_id UUID REFERENCES public.farmers(id) ON DELETE CASCADE NOT NULL,
  consumer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  guest_email TEXT,
  message TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;

-- Anyone can send an enquiry (anon + authenticated)
CREATE POLICY "Anyone can insert enquiries" ON public.enquiries
  FOR INSERT WITH CHECK (true);

-- Farmers can view enquiries for their products
CREATE POLICY "Farmers can view enquiries for their products" ON public.enquiries
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.farmers f WHERE f.id = enquiries.farmer_id AND f.user_id = auth.uid())
  );
