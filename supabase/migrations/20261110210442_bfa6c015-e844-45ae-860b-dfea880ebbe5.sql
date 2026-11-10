DROP POLICY IF EXISTS "Enable read access for authenticated users" ON public.dao_proposals;

DROP POLICY IF EXISTS "Signed-in users read profiles" ON public.profiles;
CREATE POLICY "Owner or internal staff read profiles" ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.is_csuite(auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::app_role));

DROP POLICY IF EXISTS "authed read all executions" ON public.nano_bite_executions;
CREATE POLICY "Owner reads own executions" ON public.nano_bite_executions FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'super_admin'::app_role));

DROP POLICY IF EXISTS "Authenticated users can view mesh telemetry" ON public.mesh_telemetry_events;
CREATE POLICY "Internal staff view mesh telemetry" ON public.mesh_telemetry_events FOR SELECT TO authenticated
USING (public.is_csuite(auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::app_role) OR public.has_role(auth.uid(), 'security_operator'::app_role));