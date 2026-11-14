DROP POLICY IF EXISTS "Active members read department assignments" ON public.employee_pay_centers;
CREATE POLICY "Business members read department assignments" ON public.employee_pay_centers FOR SELECT TO authenticated USING (public.has_business_access(business_id));

CREATE OR REPLACE FUNCTION public.set_employee_active(_employee_id uuid, _active boolean)
RETURNS public.employees LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_target public.employees; v_remaining int; v_new text;
BEGIN
  SELECT * INTO v_target FROM public.employees WHERE id = _employee_id FOR UPDATE;
  IF v_target.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF NOT public.can_manage_employee(_employee_id) THEN RAISE EXCEPTION 'NOT_AUTHORIZED'; END IF;
  v_new := CASE WHEN _active THEN 'active' ELSE 'inactive' END;
  IF v_target.status = v_new THEN RETURN v_target; END IF;
  IF NOT _active AND v_target.platform_role = 'org_admin' AND v_target.status = 'active' THEN
    SELECT count(*) INTO v_remaining FROM public.employees
      WHERE business_id = v_target.business_id AND platform_role = 'org_admin' AND status = 'active' AND id <> v_target.id;
    IF v_remaining = 0 THEN RAISE EXCEPTION 'LAST_ORG_ADMIN'; END IF;
  END IF;
  PERFORM public.log_employee_change(v_target, CASE WHEN _active THEN 'activate' ELSE 'deactivate' END, 'status', v_target.status, v_new);
  UPDATE public.employees SET status = v_new WHERE id = _employee_id RETURNING * INTO v_target;
  RETURN v_target;
END $$;
REVOKE ALL ON FUNCTION public.set_employee_active(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_employee_active(uuid, boolean) TO authenticated;