CREATE OR REPLACE FUNCTION public.get_team_identity_display(_business_id uuid)
RETURNS TABLE(user_id uuid, platform_guid uuid, avatar_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.user_id, p.platform_guid, p.avatar_url FROM public.profiles p
  WHERE EXISTS (SELECT 1 FROM public.employees a WHERE a.business_id = _business_id AND a.user_id = auth.uid() AND a.status = 'active')
    AND EXISTS (SELECT 1 FROM public.employees t WHERE t.business_id = _business_id AND t.user_id = p.user_id);
$$;
REVOKE ALL ON FUNCTION public.get_team_identity_display(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_team_identity_display(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.validate_team_member_key(_business_id uuid, _platform_guid uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE matched_user uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.employees a WHERE a.business_id = _business_id AND a.user_id = auth.uid() AND a.status = 'active' AND a.platform_role = 'org_admin') THEN
    RAISE EXCEPTION 'NOT_ORG_ADMIN';
  END IF;
  SELECT p.user_id INTO matched_user FROM public.profiles p WHERE p.platform_guid = _platform_guid LIMIT 1;
  IF matched_user IS NULL THEN RETURN 'not_found'; END IF;
  IF EXISTS (SELECT 1 FROM public.employees t WHERE t.business_id = _business_id AND t.user_id = matched_user) THEN RETURN 'already_provisioned'; END IF;
  RETURN 'available';
END;
$$;
REVOKE ALL ON FUNCTION public.validate_team_member_key(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.validate_team_member_key(uuid,uuid) TO authenticated;