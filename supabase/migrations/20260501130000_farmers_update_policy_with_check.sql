-- Some Postgres/RLS setups need WITH CHECK on UPDATE so name/address changes persist for own row.
DROP POLICY IF EXISTS "Farmers can update their own profile" ON public.farmers;
CREATE POLICY "Farmers can update their own profile" ON public.farmers
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
