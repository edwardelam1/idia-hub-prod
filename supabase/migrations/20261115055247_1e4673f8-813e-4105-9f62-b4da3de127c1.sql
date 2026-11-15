CREATE OR REPLACE FUNCTION public.get_my_business_memberships()
RETURNS TABLE(business_id uuid, platform_role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT DISTINCT ON (e.business_id) e.business_id, e.platform_role
 FROM public.employees e
 WHERE e.user_id = auth.uid() AND e.status = 'active'
 AND e.platform_role IN ('org_admin','team_lead','team_member')
 ORDER BY e.business_id, CASE e.platform_role WHEN 'org_admin' THEN 0 WHEN 'team_lead' THEN 1 ELSE 2 END, e.created_at, e.id;
$$;
REVOKE ALL ON FUNCTION public.get_my_business_memberships() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_business_memberships() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.resolve_service_access(_user_id uuid, _service text)
RETURNS TABLE(allowed boolean, is_operator boolean, business_id uuid, business_name text, rate numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
DECLARE _op boolean; _bid uuid; _bname text; _brate numeric;
BEGIN
 IF _service NOT IN ('utility','vulture') THEN RAISE EXCEPTION 'Unknown service %', _service USING ERRCODE = '22023'; END IF;
 _op := public.is_service_operator(_user_id);
 SELECT b.id,b.name,CASE WHEN _service='utility' THEN b.utility_rate ELSE b.vulture_rate END
 INTO _bid,_bname,_brate FROM public.businesses b
 WHERE (EXISTS (SELECT 1 FROM public.employees e WHERE e.business_id=b.id AND e.user_id=_user_id AND e.status='active' AND e.platform_role IN ('org_admin','team_lead','team_member'))
 OR (NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.business_id=b.id AND e.user_id=_user_id)
 AND EXISTS (SELECT 1 FROM public.business_users bu WHERE bu.business_id=b.id AND bu.user_id=_user_id AND bu.is_active=true)))
 AND CASE WHEN _service='utility' THEN b.utility_provisioned ELSE b.vulture_provisioned END
 ORDER BY b.id LIMIT 1;
 IF _bid IS NOT NULL THEN RETURN QUERY SELECT true,_op,_bid,_bname,_brate;
 ELSIF _op THEN RETURN QUERY SELECT true,true,NULL::uuid,NULL::text,(CASE WHEN _service='utility' THEN 2.5000 ELSE 50.0000 END)::numeric;
 ELSE RETURN QUERY SELECT false,false,NULL::uuid,NULL::text,NULL::numeric; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_service_access(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_service_access(uuid,text) TO service_role;

ALTER TABLE public.mesh_nodes ADD COLUMN business_id uuid REFERENCES public.businesses(id);
CREATE INDEX mesh_nodes_business_idx ON public.mesh_nodes(business_id);
-- Only unambiguous existing ownership may be attached; no fabricated tenants.
UPDATE public.mesh_nodes n SET business_id = m.business_id FROM (
 SELECT e.user_id, (array_agg(DISTINCT e.business_id))[1] AS business_id
 FROM public.employees e WHERE e.status='active' GROUP BY e.user_id HAVING count(DISTINCT e.business_id)=1
) m WHERE n.tenant_id=m.user_id AND n.business_id IS NULL;

CREATE OR REPLACE FUNCTION public.can_manage_vulture_nodes(_user_id uuid, _business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT _user_id IS NOT NULL AND _business_id IS NOT NULL AND EXISTS (
 SELECT 1 FROM public.employees e JOIN public.businesses b ON b.id=e.business_id
 WHERE e.user_id=_user_id AND e.business_id=_business_id AND e.status='active'
 AND e.platform_role IN ('org_admin','team_lead') AND b.vulture_provisioned=true);
$$;
REVOKE ALL ON FUNCTION public.can_manage_vulture_nodes(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.can_manage_vulture_nodes(uuid,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.can_read_business_mesh_nodes(_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT public.can_manage_vulture_nodes(auth.uid(),_business_id);
$$;
REVOKE ALL ON FUNCTION public.can_read_business_mesh_nodes(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_read_business_mesh_nodes(uuid) TO authenticated,service_role;
DROP POLICY IF EXISTS "Owners read nodes (MFA)" ON public.mesh_nodes;
CREATE POLICY "Company managers read nodes (MFA)" ON public.mesh_nodes FOR SELECT TO authenticated
USING (public.is_aal2() AND ((business_id IS NOT NULL AND public.can_read_business_mesh_nodes(business_id))
 OR (business_id IS NULL AND tenant_id=auth.uid() AND public.is_vulture_tenant(auth.uid()))));
REVOKE SELECT ON public.mesh_nodes FROM authenticated;
GRANT SELECT (id,node_id,tenant_id,business_id,label,ip_allowlist,key_prefix,status,created_at,updated_at,last_used_at,cjis_isolated,expires_at,revoked_at,revoked_by,revoked_ip,revocation_reason,rotated_from) ON public.mesh_nodes TO authenticated;
GRANT ALL ON public.mesh_nodes TO service_role;