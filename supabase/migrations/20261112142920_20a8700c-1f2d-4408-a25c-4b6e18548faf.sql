GRANT EXECUTE ON FUNCTION public.provision_ephemeral_employee(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.provision_employee_via_aca(uuid, uuid, text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.provision_ephemeral_employee(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.provision_employee_via_aca(uuid, uuid, text) FROM anon, PUBLIC;
CREATE OR REPLACE FUNCTION public.get_user_business_access(p_user_id uuid DEFAULT auth.uid())
 RETURNS TABLE(business_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT e.business_id FROM employees e WHERE e.user_id = p_user_id AND e.status = 'active' AND p_user_id = auth.uid()
  UNION
  SELECT bu.business_id FROM business_users bu WHERE bu.user_id = p_user_id AND bu.is_active = true AND p_user_id = auth.uid();
$$;