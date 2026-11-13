CREATE TABLE public.employee_pay_centers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), business_id uuid NOT NULL REFERENCES public.businesses(id), employee_id uuid NOT NULL REFERENCES public.employees(id), pay_center_id uuid NOT NULL REFERENCES public.business_pay_centers(id), can_buy boolean NOT NULL DEFAULT false, can_spend boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(employee_id,pay_center_id)
);
GRANT SELECT ON public.employee_pay_centers TO authenticated;
GRANT ALL ON public.employee_pay_centers TO service_role;
ALTER TABLE public.employee_pay_centers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active members read department assignments" ON public.employee_pay_centers FOR SELECT TO authenticated USING ((public.employee_actor(business_id)).id IS NOT NULL);
CREATE FUNCTION public.guard_employee_pay_center() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.employees; old_json text; new_json text;
BEGIN
 SELECT * INTO t FROM public.employees WHERE id=coalesce(NEW.employee_id,OLD.employee_id);
 IF TG_OP <> 'DELETE' THEN
  IF NOT EXISTS(SELECT 1 FROM public.business_pay_centers WHERE id=NEW.pay_center_id AND business_id=t.business_id AND removed_at IS NULL AND is_active) OR NEW.business_id<>t.business_id THEN RAISE EXCEPTION 'PAY_CENTER_INACTIVE_OR_WRONG_BUSINESS'; END IF;
  NEW.updated_at:=now();
 END IF;
 old_json:=CASE WHEN TG_OP='INSERT' THEN NULL ELSE jsonb_build_object('pay_center_id',OLD.pay_center_id,'can_buy',OLD.can_buy,'can_spend',OLD.can_spend)::text END;
 new_json:=CASE WHEN TG_OP='DELETE' THEN NULL ELSE jsonb_build_object('pay_center_id',NEW.pay_center_id,'can_buy',NEW.can_buy,'can_spend',NEW.can_spend)::text END;
 IF old_json IS DISTINCT FROM new_json THEN PERFORM public.log_employee_change(t,'edit','pay_center_permissions',old_json,new_json); END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER employee_pay_center_guard BEFORE INSERT OR UPDATE OR DELETE ON public.employee_pay_centers FOR EACH ROW EXECUTE FUNCTION public.guard_employee_pay_center();
INSERT INTO public.employee_pay_centers(business_id,employee_id,pay_center_id,can_buy,can_spend)
 SELECT e.business_id,e.id,e.pay_center_id,e.can_buy_credits,e.can_spend_company_credits FROM public.employees e JOIN public.business_pay_centers p ON p.id=e.pay_center_id AND p.is_active AND p.removed_at IS NULL;
CREATE FUNCTION public.set_employee_pay_centers(_employee_id uuid,_assignments jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.employees; item jsonb;
BEGIN
 SELECT * INTO t FROM public.employees WHERE id=_employee_id FOR UPDATE;
 IF t.id IS NULL THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
 PERFORM public.require_org_admin(t.business_id);
 IF jsonb_typeof(_assignments)<>'array' OR jsonb_array_length(_assignments)>100 THEN RAISE EXCEPTION 'INVALID_ASSIGNMENTS'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(_assignments) LOOP
  INSERT INTO public.employee_pay_centers(business_id,employee_id,pay_center_id,can_buy,can_spend) VALUES(t.business_id,t.id,(item->>'pay_center_id')::uuid,coalesce((item->>'can_buy')::boolean,false),coalesce((item->>'can_spend')::boolean,false))
  ON CONFLICT(employee_id,pay_center_id) DO UPDATE SET can_buy=excluded.can_buy,can_spend=excluded.can_spend;
 END LOOP;
 DELETE FROM public.employee_pay_centers WHERE employee_id=t.id AND pay_center_id NOT IN(SELECT (value->>'pay_center_id')::uuid FROM jsonb_array_elements(_assignments));
 UPDATE public.employees SET can_buy_credits=EXISTS(SELECT 1 FROM public.employee_pay_centers WHERE employee_id=t.id AND can_buy),can_spend_company_credits=EXISTS(SELECT 1 FROM public.employee_pay_centers WHERE employee_id=t.id AND can_spend) WHERE id=t.id;
END $$;
REVOKE ALL ON FUNCTION public.set_employee_pay_centers(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_employee_pay_centers(uuid,jsonb) TO authenticated;
CREATE FUNCTION public.get_my_pay_centers() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',p.id,'business_id',p.business_id,'name',p.name,'balance',public.business_wallet_balance(p.business_id,p.id),'can_buy',e.platform_role='org_admin' OR coalesce(a.can_buy,false),'can_spend',e.platform_role='org_admin' OR coalesce(a.can_spend,false)) ORDER BY p.name),'[]'::jsonb)
 FROM public.employees e JOIN public.business_pay_centers p ON p.business_id=e.business_id AND p.is_active AND p.removed_at IS NULL LEFT JOIN public.employee_pay_centers a ON a.employee_id=e.id AND a.pay_center_id=p.id
 WHERE e.user_id=auth.uid() AND e.status='active' AND NOT coalesce(e.is_ephemeral,false) AND (e.platform_role='org_admin' OR coalesce(a.can_buy,false) OR coalesce(a.can_spend,false));
$$;
REVOKE ALL ON FUNCTION public.get_my_pay_centers() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_pay_centers() TO authenticated;
CREATE FUNCTION public.authorize_pay_center(_user_id uuid,_pay_center_id uuid,_operation text) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE p public.business_pay_centers; e public.employees;
BEGIN
 IF _operation NOT IN('buy','spend') THEN RAISE EXCEPTION 'INVALID_OPERATION'; END IF;
 SELECT * INTO p FROM public.business_pay_centers WHERE id=_pay_center_id AND is_active AND removed_at IS NULL;
 IF p.id IS NULL THEN RAISE EXCEPTION 'PAY_CENTER_INACTIVE'; END IF;
 SELECT * INTO e FROM public.employees WHERE user_id=_user_id AND business_id=p.business_id AND status='active' AND NOT coalesce(is_ephemeral,false) LIMIT 1;
 IF e.id IS NULL THEN RAISE EXCEPTION 'NOT_AUTHORIZED_FOR_PAY_CENTER'; END IF;
 IF e.platform_role<>'org_admin' AND NOT EXISTS(SELECT 1 FROM public.employee_pay_centers a WHERE a.employee_id=e.id AND a.pay_center_id=p.id AND CASE _operation WHEN 'buy' THEN a.can_buy ELSE a.can_spend END) THEN RAISE EXCEPTION 'NOT_AUTHORIZED_FOR_PAY_CENTER'; END IF;
 RETURN e.id;
END $$;
REVOKE ALL ON FUNCTION public.authorize_pay_center(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_pay_center(uuid,uuid,text) TO service_role;
CREATE FUNCTION public.route_pay_center_ledger() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE pc uuid; emp uuid; biz uuid; bal numeric; value numeric; ref text;
BEGIN
 IF NEW.metadata->>'pay_center_id' IS NULL THEN RETURN NEW; END IF;
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVER_SETTLEMENT_REQUIRED'; END IF;
 pc:=(NEW.metadata->>'pay_center_id')::uuid;
 value:=(NEW.metadata->>'company_credit_amount')::numeric;
 IF value IS NULL OR value=0 THEN RAISE EXCEPTION 'INVALID_COMPANY_AMOUNT'; END IF;
 NEW.amount:=0;
 IF TG_OP='UPDATE' AND (OLD.metadata->>'pay_center_id' IS DISTINCT FROM NEW.metadata->>'pay_center_id' OR OLD.metadata->>'company_credit_amount' IS DISTINCT FROM NEW.metadata->>'company_credit_amount') THEN RAISE EXCEPTION 'IMMUTABLE_PAYMENT_DESTINATION'; END IF;
 IF value<0 OR NEW.status::text IN('completed','settled') THEN
  IF value<0 THEN emp:=public.authorize_pay_center(NEW.user_id,pc,'spend');
  ELSE
   IF TG_OP='INSERT' THEN emp:=public.authorize_pay_center(NEW.user_id,pc,'buy'); ELSE emp:=(OLD.metadata->>'company_employee_id')::uuid; END IF;
  END IF;
  SELECT business_id INTO biz FROM public.business_pay_centers WHERE id=pc;
  PERFORM pg_advisory_xact_lock(hashtext('bizwallet:'||biz::text));
  ref:='synapse:'||NEW.id::text;
  IF NOT EXISTS(SELECT 1 FROM public.business_credit_ledger WHERE business_id=biz AND reference_id=ref) THEN
   bal:=public.business_wallet_balance(biz,pc);
   IF value<0 AND bal+value<0 THEN RAISE EXCEPTION 'INSUFFICIENT_PAY_CENTER_FUNDS'; END IF;
   INSERT INTO public.business_credit_ledger(business_id,pay_center_id,employee_id,amount,entry_type,description,reference_id,created_by) VALUES(biz,pc,emp,value,CASE WHEN value>0 THEN 'PURCHASE' ELSE 'USAGE_CONSUMPTION' END,NEW.description,ref,NEW.user_id);
  END IF;
 ELSE
  emp:=public.authorize_pay_center(NEW.user_id,pc,'buy');
 END IF;
 NEW.metadata:=NEW.metadata||jsonb_build_object('company_employee_id',emp,'payment_source','pay_center');
 RETURN NEW;
END $$;
CREATE TRIGGER a_route_pay_center_ledger BEFORE INSERT OR UPDATE ON public.synapse_credit_ledger FOR EACH ROW EXECUTE FUNCTION public.route_pay_center_ledger();
CREATE UNIQUE INDEX business_credit_reference_unique ON public.business_credit_ledger(business_id,reference_id) WHERE reference_id IS NOT NULL;
CREATE FUNCTION public.clear_removed_center_assignments() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.removed_at IS NOT NULL AND OLD.removed_at IS NULL THEN DELETE FROM public.employee_pay_centers WHERE pay_center_id=NEW.id; END IF; RETURN NEW; END $$;
CREATE TRIGGER clear_removed_center_assignments AFTER UPDATE ON public.business_pay_centers FOR EACH ROW EXECUTE FUNCTION public.clear_removed_center_assignments();
CREATE OR REPLACE FUNCTION public.get_business_wallet_summary(_business_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.employees;
BEGIN
 a:=public.employee_actor(_business_id); IF a.id IS NULL THEN RAISE EXCEPTION 'NOT_A_MEMBER'; END IF;
 RETURN jsonb_build_object('central_balance',public.business_wallet_balance(_business_id,NULL),'pay_centers',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'code',p.code,'is_active',p.is_active,'created_at',p.created_at,'balance',public.business_wallet_balance(_business_id,p.id),'member_count',(SELECT count(*) FROM public.employee_pay_centers m JOIN public.employees e ON e.id=m.employee_id WHERE m.pay_center_id=p.id AND e.status='active'),'spend_30d',(SELECT coalesce(-sum(amount),0) FROM public.business_credit_ledger l WHERE l.pay_center_id=p.id AND l.entry_type='USAGE_CONSUMPTION' AND l.created_at>now()-interval '30 days')) ORDER BY p.is_active DESC,p.name) FROM public.business_pay_centers p WHERE p.business_id=_business_id AND p.removed_at IS NULL),'[]'::jsonb));
END $$;