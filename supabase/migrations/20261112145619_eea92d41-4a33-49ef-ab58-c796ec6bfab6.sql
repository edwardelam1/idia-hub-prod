CREATE TABLE public.employee_profile_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  business_id uuid NOT NULL,
  changed_by uuid NOT NULL,
  changed_by_name text,
  action text NOT NULL,
  field text,
  old_value text,
  new_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.employee_profile_changes TO authenticated;
GRANT ALL ON public.employee_profile_changes TO service_role;
ALTER TABLE public.employee_profile_changes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Business members read change history" ON public.employee_profile_changes
  FOR SELECT TO authenticated USING (public.has_business_access(business_id));
CREATE INDEX employee_profile_changes_emp_idx ON public.employee_profile_changes(employee_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.employee_actor(_business_id uuid)
RETURNS public.employees LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM public.employees WHERE business_id = _business_id AND user_id = auth.uid() AND status = 'active'
  ORDER BY CASE platform_role WHEN 'org_admin' THEN 0 WHEN 'team_lead' THEN 1 ELSE 2 END LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_employee(_employee_id uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.employees; a public.employees;
BEGIN
  SELECT * INTO t FROM public.employees WHERE id = _employee_id;
  IF t.id IS NULL THEN RETURN false; END IF;
  a := public.employee_actor(t.business_id);
  IF a.id IS NULL THEN RETURN false; END IF;
  IF a.platform_role = 'org_admin' THEN RETURN true; END IF;
  IF a.platform_role = 'team_lead' AND t.platform_role IN ('team_lead','team_member') THEN RETURN true; END IF;
  RETURN false;
END $$;

CREATE OR REPLACE FUNCTION public.log_employee_change(_t public.employees, _action text, _field text, _old text, _new text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.employees;
BEGIN
  a := public.employee_actor(_t.business_id);
  INSERT INTO public.employee_profile_changes(employee_id, business_id, changed_by, changed_by_name, action, field, old_value, new_value)
  VALUES (_t.id, _t.business_id, auth.uid(), a.name, _action, _field, _old, _new);
END $$;

CREATE OR REPLACE FUNCTION public.revoke_employee(_employee_id uuid)
RETURNS public.employees LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_target public.employees; v_remaining int;
BEGIN
  SELECT * INTO v_target FROM public.employees WHERE id = _employee_id;
  IF v_target.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF NOT public.can_manage_employee(_employee_id) THEN RAISE EXCEPTION 'NOT_AUTHORIZED'; END IF;
  IF v_target.status <> 'active' THEN RAISE EXCEPTION 'ALREADY_REVOKED'; END IF;
  IF v_target.platform_role = 'org_admin' THEN
    SELECT count(*) INTO v_remaining FROM public.employees
      WHERE business_id = v_target.business_id AND platform_role = 'org_admin' AND status = 'active' AND id <> v_target.id;
    IF v_remaining = 0 THEN RAISE EXCEPTION 'LAST_ORG_ADMIN_DELETE_ORG'; END IF;
  END IF;
  PERFORM public.log_employee_change(v_target, 'revoke', 'status', v_target.status, 'suspended');
  UPDATE public.employees SET status = 'suspended' WHERE id = _employee_id RETURNING * INTO v_target;
  RETURN v_target;
END $$;

CREATE OR REPLACE FUNCTION public.grant_employee_access(_employee_id uuid)
RETURNS public.employees LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_target public.employees;
BEGIN
  SELECT * INTO v_target FROM public.employees WHERE id = _employee_id;
  IF v_target.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF NOT public.can_manage_employee(_employee_id) THEN RAISE EXCEPTION 'NOT_AUTHORIZED'; END IF;
  IF v_target.status = 'active' THEN RAISE EXCEPTION 'ALREADY_ACTIVE'; END IF;
  PERFORM public.log_employee_change(v_target, 'grant', 'status', v_target.status, 'active');
  UPDATE public.employees SET status = 'active' WHERE id = _employee_id RETURNING * INTO v_target;
  RETURN v_target;
END $$;

CREATE OR REPLACE FUNCTION public.update_employee_profile(_employee_id uuid, _changes jsonb)
RETURNS public.employees LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_target public.employees; a public.employees; k text; v_old text; v_new text; v_remaining int;
BEGIN
  SELECT * INTO v_target FROM public.employees WHERE id = _employee_id;
  IF v_target.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF NOT public.can_manage_employee(_employee_id) THEN RAISE EXCEPTION 'NOT_AUTHORIZED'; END IF;
  a := public.employee_actor(v_target.business_id);
  FOR k IN SELECT jsonb_object_keys(_changes) LOOP
    IF k NOT IN ('name','job_title','platform_role','hire_date','notes') THEN RAISE EXCEPTION 'FIELD_NOT_EDITABLE: %', k; END IF;
  END LOOP;
  IF _changes ? 'platform_role' THEN
    v_new := _changes->>'platform_role';
    IF a.platform_role <> 'org_admin' AND v_new = 'org_admin' THEN RAISE EXCEPTION 'NOT_AUTHORIZED_ROLE'; END IF;
    IF v_target.platform_role = 'org_admin' AND v_new <> 'org_admin' THEN
      SELECT count(*) INTO v_remaining FROM public.employees
        WHERE business_id = v_target.business_id AND platform_role = 'org_admin' AND status = 'active' AND id <> v_target.id;
      IF v_remaining = 0 THEN RAISE EXCEPTION 'LAST_ORG_ADMIN'; END IF;
    END IF;
  END IF;
  IF _changes ? 'name' AND coalesce(btrim(_changes->>'name'),'') = '' THEN RAISE EXCEPTION 'NAME_REQUIRED'; END IF;
  FOR k IN SELECT jsonb_object_keys(_changes) LOOP
    v_old := CASE k WHEN 'name' THEN v_target.name WHEN 'job_title' THEN v_target.job_title
      WHEN 'platform_role' THEN v_target.platform_role WHEN 'hire_date' THEN v_target.hire_date::text ELSE v_target.notes END;
    v_new := nullif(btrim(_changes->>k), '');
    IF v_old IS DISTINCT FROM v_new THEN
      PERFORM public.log_employee_change(v_target, CASE WHEN k='platform_role' THEN 'role_change' ELSE 'edit' END, k, v_old, v_new);
    END IF;
  END LOOP;
  UPDATE public.employees SET
    name = CASE WHEN _changes ? 'name' THEN btrim(_changes->>'name') ELSE name END,
    job_title = CASE WHEN _changes ? 'job_title' THEN nullif(btrim(_changes->>'job_title'),'') ELSE job_title END,
    platform_role = CASE WHEN _changes ? 'platform_role' THEN _changes->>'platform_role' ELSE platform_role END,
    hire_date = CASE WHEN _changes ? 'hire_date' THEN nullif(_changes->>'hire_date','')::date ELSE hire_date END,
    notes = CASE WHEN _changes ? 'notes' THEN nullif(btrim(_changes->>'notes'),'') ELSE notes END
  WHERE id = _employee_id RETURNING * INTO v_target;
  RETURN v_target;
END $$;

REVOKE ALL ON FUNCTION public.employee_actor(uuid), public.log_employee_change(public.employees,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.can_manage_employee(uuid), public.revoke_employee(uuid), public.grant_employee_access(uuid), public.update_employee_profile(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_employee(uuid), public.revoke_employee(uuid), public.grant_employee_access(uuid), public.update_employee_profile(uuid, jsonb) TO authenticated;