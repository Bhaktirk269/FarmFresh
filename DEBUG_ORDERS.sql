-- RUN THIS IN SUPABASE → SQL EDITOR to debug empty orders

-- 1. Check if orders table has data (bypass RLS)
-- Note: This requires being logged in as authenticated user
SELECT 
  COUNT(*) as total_orders,
  COUNT(DISTINCT consumer_id) as unique_consumers
FROM public.orders;

-- 2. Get your user ID (run this while logged in)
SELECT auth.uid() as your_user_id;

-- 3. Check if YOU have any orders
SELECT 
  id, 
  consumer_id, 
  status, 
  total_amount, 
  created_at
FROM public.orders
WHERE consumer_id = auth.uid()
ORDER BY created_at DESC;

-- 4. Check if RLS policy is allowing SELECT (simple test)
-- If this returns 0, then RLS is blocking you from viewing orders
SELECT 
  COUNT(*) as visible_orders
FROM public.orders
WHERE auth.uid() = consumer_id;

-- 5. Check if there's a mismatch in how orders were created
-- This shows ALL orders (requires admin or needs policy adjustment)
-- SELECT id, consumer_id, status, total_amount, created_at FROM public.orders LIMIT 10;

-- 6. Test if the policy condition works
-- Returns TRUE if your auth.uid matches consumer_id
SELECT 
  o.id,
  o.consumer_id,
  auth.uid() = o.consumer_id as policy_allows_read
FROM public.orders o
LIMIT 1;
