CREATE TABLE public.business_pay_centers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text,
  is_active boolean NOT NULL DEFAULT true,
  removed_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX business_pay_centers_name_uq ON public.business_pay_centers(business_id, lower(name)) WHERE removed_at IS NULL;
GRANT SELECT ON public.business_pay_centers TO authenticated;
GRANT ALL ON public.business_pay_centers TO service_role;
ALTER TABLE public.business_pay_centers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view pay centers" ON public.business_pay_centers FOR SELECT TO authenticated
  USING ((public.employee_actor(business_id)).id IS NOT NULL);

CREATE TABLE public.business_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  pay_center_id uuid REFERENCES public.business_pay_centers(id),
  employee_id uuid REFERENCES public.employees(id),
  amount numeric(18,4) NOT NULL,
  entry_type text NOT NULL,
  description text,
  reference_id text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_credit_ledger_biz ON public.business_credit_ledger(business_id, pay_center_id);
CREATE UNIQUE INDEX business_credit_ledger_ref_uq ON public.business_credit_ledger(business_id, entry_type, reference_id) WHERE reference_id IS NOT NULL AND entry_type IN ('PURCHASE','USAGE_CONSUMPTION');
GRANT SELECT ON public.business_credit_ledger TO authenticated;
GRANT ALL ON public.business_credit_ledger TO service_role;
ALTER TABLE public.business_credit_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view company ledger" ON public.business_credit_ledger FOR SELECT TO authenticated
  USING ((public.employee_actor(business_id)).id IS NOT NULL);

CREATE OR REPLACE FUNCTION public.business_credit_ledger_guard() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN RAISE EXCEPTION 'LEDGER_APPEND_ONLY'; END IF;
  IF NEW.entry_type NOT IN ('PURCHASE','ALLOCATION_TRANSFER','USAGE_CONSUMPTION','RECLAIM') THEN RAISE EXCEPTION 'INVALID_ENTRY_TYPE'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER business_credit_ledger_guard BEFORE INSERT OR UPDATE OR DELETE ON public.business_credit_ledger
  FOR EACH ROW EXECUTE FUNCTION public.business_credit_ledger_guard();

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS pay_center_id uuid REFERENCES public.business_pay_centers(id),
  ADD COLUMN IF NOT EXISTS can_buy_credits boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_spend_company_credits boolean NOT NULL DEFAULT false;
UPDATE public.employees SET can_buy_credits = true WHERE platform_role = 'org_admin';

CREATE OR REPLACE FUNCTION public.business_wallet_balance(_business_id uuid, _pay_center_id uuid)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(sum(amount),0) FROM public.business_credit_ledger
  WHERE business_id = _business_id AND pay_center_id IS NOT DISTINCT FROM _pay_center_id;
$$;
REVOKE ALL ON FUNCTION public.business_wallet_balance(uuid,uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.require_org_admin(_business_id uuid) RETURNS public.employees
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.employees;
BEGIN
  a := public.employee_actor(_business_id);
  IF a.id IS NULL OR a.platform_role <> 'org_admin' THEN RAISE EXCEPTION 'NOT_ORG_ADMIN'; END IF;
  RETURN a;
END $$;
REVOKE ALL ON FUNCTION public.require_org_admin(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_business_wallet_summary(_business_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.employees;
BEGIN
  a := public.employee_actor(_business_id);
  IF a.id IS NULL THEN RAISE EXCEPTION 'NOT_A_MEMBER'; END IF;
  RETURN jsonb_build_object(
    'central_balance', public.business_wallet_balance(_business_id, NULL),
    'pay_centers', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'code', p.code, 'is_active', p.is_active, 'created_at', p.created_at,
        'balance', public.business_wallet_balance(_business_id, p.id),
        'member_count', (SELECT count(*) FROM public.employees e WHERE e.pay_center_id = p.id AND e.status = 'active'),
        'spend_30d', (SELECT coalesce(-sum(amount),0) FROM public.business_credit_ledger l WHERE l.pay_center_id = p.id AND l.entry_type = 'USAGE_CONSUMPTION' AND l.created_at > now() - interval '30 days')
      ) ORDER BY p.is_active DESC, p.name) FROM public.business_pay_centers p WHERE p.business_id = _business_id AND p.removed_at IS NULL), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.create_pay_center(_business_id uuid, _name text, _code text DEFAULT NULL)
RETURNS public.business_pay_centers LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.employees; r public.business_pay_centers;
BEGIN
  a := public.require_org_admin(_business_id);
  IF coalesce(btrim(_name),'') = '' THEN RAISE EXCEPTION 'NAME_REQUIRED'; END IF;
  IF length(btrim(_name)) > 60 THEN RAISE EXCEPTION 'NAME_TOO_LONG'; END IF;
  IF EXISTS (SELECT 1 FROM public.business_pay_centers WHERE business_id = _business_id AND removed_at IS NULL AND lower(name) = lower(btrim(_name))) THEN
    RAISE EXCEPTION 'DUPLICATE_NAME'; END IF;
  INSERT INTO public.business_pay_centers(business_id, name, code, created_by)
  VALUES (_business_id, btrim(_name), nullif(upper(btrim(coalesce(_code,''))),''), auth.uid()) RETURNING * INTO r;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.set_pay_center_active(_pay_center_id uuid, _active boolean)
RETURNS public.business_pay_centers LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.business_pay_centers;
BEGIN
  SELECT * INTO r FROM public.business_pay_centers WHERE id = _pay_center_id AND removed_at IS NULL;
  IF r.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  PERFORM public.require_org_admin(r.business_id);
  UPDATE public.business_pay_centers SET is_active = _active, updated_at = now() WHERE id = _pay_center_id RETURNING * INTO r;
  RETURN r;
END $$;

CREATE OR REPLACE FUNCTION public.remove_pay_center(_pay_center_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.business_pay_centers; v_bal numeric; v_count int;
BEGIN
  SELECT * INTO r FROM public.business_pay_centers WHERE id = _pay_center_id AND removed_at IS NULL FOR UPDATE;
  IF r.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  PERFORM public.require_org_admin(r.business_id);
  v_bal := public.business_wallet_balance(r.business_id, r.id);
  IF v_bal <> 0 THEN
    INSERT INTO public.business_credit_ledger(business_id, pay_center_id, amount, entry_type, description, created_by)
    VALUES (r.business_id, r.id, -v_bal, 'RECLAIM', 'Returned to central wallet: ' || r.name || ' removed', auth.uid()),
           (r.business_id, NULL, v_bal, 'RECLAIM', 'Reclaimed from removed pay center ' || r.name, auth.uid());
  END IF;
  UPDATE public.employees SET pay_center_id = NULL WHERE pay_center_id = r.id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  UPDATE public.business_pay_centers SET is_active = false, removed_at = now(), updated_at = now() WHERE id = r.id;
  RETURN jsonb_build_object('reclaimed', v_bal, 'unassigned_members', v_count);
END $$;

CREATE OR REPLACE FUNCTION public.allocate_credits_to_pay_center(_business_id uuid, _pay_center_id uuid, _amount numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.employees; r public.business_pay_centers; v_central numeric; v_center numeric;
BEGIN
  a := public.require_org_admin(_business_id);
  IF _amount IS NULL OR _amount = 0 THEN RAISE EXCEPTION 'INVALID_AMOUNT'; END IF;
  SELECT * INTO r FROM public.business_pay_centers WHERE id = _pay_center_id AND business_id = _business_id AND removed_at IS NULL;
  IF r.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('bizwallet:' || _business_id::text));
  IF _amount > 0 THEN
    IF NOT r.is_active THEN RAISE EXCEPTION 'PAY_CENTER_INACTIVE'; END IF;
    v_central := public.business_wallet_balance(_business_id, NULL);
    IF v_central < _amount THEN RAISE EXCEPTION 'INSUFFICIENT_CENTRAL_FUNDS'; END IF;
  ELSE
    v_center := public.business_wallet_balance(_business_id, r.id);
    IF v_center < -_amount THEN RAISE EXCEPTION 'INSUFFICIENT_PAY_CENTER_FUNDS'; END IF;
  END IF;
  INSERT INTO public.business_credit_ledger(business_id, pay_center_id, employee_id, amount, entry_type, description, created_by)
  VALUES (_business_id, NULL, a.id, -_amount, CASE WHEN _amount > 0 THEN 'ALLOCATION_TRANSFER' ELSE 'RECLAIM' END,
          CASE WHEN _amount > 0 THEN 'Allocated to ' ELSE 'Reclaimed from ' END || r.name, auth.uid()),
         (_business_id, r.id, a.id, _amount, CASE WHEN _amount > 0 THEN 'ALLOCATION_TRANSFER' ELSE 'RECLAIM' END,
          CASE WHEN _amount > 0 THEN 'Allocation from central wallet' ELSE 'Returned to central wallet' END, auth.uid());
  RETURN jsonb_build_object('central_balance', public.business_wallet_balance(_business_id, NULL), 'pay_center_balance', public.business_wallet_balance(_business_id, r.id));
END $$;

CREATE OR REPLACE FUNCTION public.deduct_business_credits(_business_id uuid, _amount numeric, _reason text, _reference_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a public.employees; r public.business_pay_centers; v_bal numeric; v_existing uuid;
BEGIN
  a := public.employee_actor(_business_id);
  IF a.id IS NULL OR NOT a.can_spend_company_credits THEN RAISE EXCEPTION 'NOT_AUTHORIZED_TO_SPEND'; END IF;
  IF a.pay_center_id IS NULL THEN RAISE EXCEPTION 'NO_PAY_CENTER'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'INVALID_AMOUNT'; END IF;
  IF coalesce(_reference_id,'') = '' THEN RAISE EXCEPTION 'REFERENCE_REQUIRED'; END IF;
  SELECT id INTO v_existing FROM public.business_credit_ledger WHERE business_id = _business_id AND entry_type = 'USAGE_CONSUMPTION' AND reference_id = _reference_id;
  IF v_existing IS NOT NULL THEN RETURN jsonb_build_object('ledger_id', v_existing, 'duplicate', true); END IF;
  SELECT * INTO r FROM public.business_pay_centers WHERE id = a.pay_center_id AND removed_at IS NULL;
  IF r.id IS NULL OR NOT r.is_active THEN RAISE EXCEPTION 'PAY_CENTER_INACTIVE'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('bizwallet:' || _business_id::text));
  v_bal := public.business_wallet_balance(_business_id, r.id);
  IF v_bal < _amount THEN RAISE EXCEPTION 'INSUFFICIENT_PAY_CENTER_FUNDS: %', r.name; END IF;
  INSERT INTO public.business_credit_ledger(business_id, pay_center_id, employee_id, amount, entry_type, description, reference_id, created_by)
  VALUES (_business_id, r.id, a.id, -_amount, 'USAGE_CONSUMPTION', left(coalesce(_reason,'Usage'),200), _reference_id, auth.uid())
  RETURNING id INTO v_existing;
  RETURN jsonb_build_object('ledger_id', v_existing, 'balance', v_bal - _amount);
END $$;

CREATE OR REPLACE FUNCTION public.set_employee_credit_access(_employee_id uuid, _pay_center_id uuid, _can_spend boolean, _can_buy boolean)
RETURNS public.employees LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t public.employees; a public.employees; v_old_pc text; v_new_pc text;
BEGIN
  SELECT * INTO t FROM public.employees WHERE id = _employee_id;
  IF t.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  a := public.require_org_admin(t.business_id);
  IF _pay_center_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.business_pay_centers WHERE id = _pay_center_id AND business_id = t.business_id AND removed_at IS NULL AND is_active) THEN
    RAISE EXCEPTION 'PAY_CENTER_INACTIVE'; END IF;
  IF t.pay_center_id IS DISTINCT FROM _pay_center_id THEN
    SELECT name INTO v_old_pc FROM public.business_pay_centers WHERE id = t.pay_center_id;
    SELECT name INTO v_new_pc FROM public.business_pay_centers WHERE id = _pay_center_id;
    PERFORM public.log_employee_change(t, 'edit', 'pay_center', v_old_pc, v_new_pc);
  END IF;
  IF t.can_spend_company_credits IS DISTINCT FROM _can_spend THEN
    PERFORM public.log_employee_change(t, 'edit', 'can_spend_company_credits', t.can_spend_company_credits::text, _can_spend::text); END IF;
  IF t.can_buy_credits IS DISTINCT FROM _can_buy THEN
    PERFORM public.log_employee_change(t, 'edit', 'can_buy_credits', t.can_buy_credits::text, _can_buy::text); END IF;
  UPDATE public.employees SET pay_center_id = _pay_center_id, can_spend_company_credits = _can_spend, can_buy_credits = _can_buy
  WHERE id = _employee_id RETURNING * INTO t;
  RETURN t;
END $$;

REVOKE ALL ON FUNCTION public.get_business_wallet_summary(uuid), public.create_pay_center(uuid,text,text), public.set_pay_center_active(uuid,boolean),
  public.remove_pay_center(uuid), public.allocate_credits_to_pay_center(uuid,uuid,numeric), public.deduct_business_credits(uuid,numeric,text,text),
  public.set_employee_credit_access(uuid,uuid,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_business_wallet_summary(uuid), public.create_pay_center(uuid,text,text), public.set_pay_center_active(uuid,boolean),
  public.remove_pay_center(uuid), public.allocate_credits_to_pay_center(uuid,uuid,numeric), public.deduct_business_credits(uuid,numeric,text,text),
  public.set_employee_credit_access(uuid,uuid,boolean,boolean) TO authenticated;