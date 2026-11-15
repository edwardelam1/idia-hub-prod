ALTER FUNCTION public.get_my_business_memberships() SECURITY INVOKER;
CREATE OR REPLACE FUNCTION public.can_read_business_mesh_nodes(_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public AS $$
 SELECT EXISTS (SELECT 1 FROM public.employees e JOIN public.businesses b ON b.id=e.business_id
 WHERE e.user_id=auth.uid() AND e.business_id=_business_id AND e.status='active'
 AND e.platform_role IN ('org_admin','team_lead') AND b.vulture_provisioned=true);
$$;
REVOKE ALL ON FUNCTION public.can_read_business_mesh_nodes(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_read_business_mesh_nodes(uuid) TO authenticated,service_role;