CREATE POLICY "Trusted server observation access" ON public.security_threat_observations FOR ALL TO service_role USING (true) WITH CHECK (true);
REVOKE EXECUTE ON FUNCTION public.get_security_defense_coverage() FROM authenticated;
