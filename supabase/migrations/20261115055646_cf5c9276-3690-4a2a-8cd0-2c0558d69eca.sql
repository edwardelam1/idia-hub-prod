DROP POLICY IF EXISTS "Users can access their business data" ON public.businesses;
CREATE POLICY "Active members read their company" ON public.businesses FOR SELECT TO authenticated USING (
 EXISTS (SELECT 1 FROM public.employees e WHERE e.business_id=businesses.id AND e.user_id=auth.uid() AND e.status='active')
 OR (NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.business_id=businesses.id AND e.user_id=auth.uid())
 AND EXISTS (SELECT 1 FROM public.business_users bu WHERE bu.business_id=businesses.id AND bu.user_id=auth.uid() AND bu.is_active=true)));
CREATE POLICY "Active Org Admins edit company details" ON public.businesses FOR UPDATE TO authenticated
USING (EXISTS (SELECT 1 FROM public.employees e WHERE e.business_id=businesses.id AND e.user_id=auth.uid() AND e.status='active' AND e.platform_role='org_admin'))
WITH CHECK (EXISTS (SELECT 1 FROM public.employees e WHERE e.business_id=businesses.id AND e.user_id=auth.uid() AND e.status='active' AND e.platform_role='org_admin'));
GRANT SELECT,UPDATE ON public.businesses TO authenticated;
GRANT ALL ON public.businesses TO service_role;