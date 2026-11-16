ALTER TABLE public.vulture_ledger ADD COLUMN business_id uuid REFERENCES public.businesses(id), ADD COLUMN pay_center_id uuid REFERENCES public.business_pay_centers(id), ADD COLUMN billing_source text NOT NULL DEFAULT 'personal' CHECK (billing_source IN ('personal','company','pay_center'));
CREATE INDEX vulture_ledger_business_idx ON public.vulture_ledger(business_id);
CREATE OR REPLACE FUNCTION public.vulture_wallet_balance(_user_id uuid,_business_id uuid,_source text,_pay_center_id uuid DEFAULT NULL)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE e public.employees; p public.business_pay_centers;
BEGIN
 IF _source NOT IN ('personal','company','pay_center') THEN RAISE EXCEPTION 'INVALID_PAYMENT_SOURCE'; END IF;
 SELECT * INTO e FROM public.employees WHERE user_id=_user_id AND business_id=_business_id AND status='active' AND NOT coalesce(is_ephemeral,false) LIMIT 1;
 IF e.id IS NULL THEN RAISE EXCEPTION 'ACTIVE_BUSINESS_MEMBERSHIP_REQUIRED' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.businesses WHERE id=_business_id AND vulture_provisioned) THEN RAISE EXCEPTION 'NOT_PROVISIONED' USING ERRCODE='42501'; END IF;
 IF _source='personal' THEN
  IF _pay_center_id IS NOT NULL THEN RAISE EXCEPTION 'INVALID_PAYMENT_SOURCE'; END IF;
  RETURN coalesce(public.get_synapse_balance(_user_id),0);
 END IF;
 IF _source='pay_center' THEN
  PERFORM public.authorize_pay_center(_user_id,_pay_center_id,'spend');
  SELECT * INTO p FROM public.business_pay_centers WHERE id=_pay_center_id;
  IF p.business_id IS DISTINCT FROM _business_id THEN RAISE EXCEPTION 'PAY_CENTER_BUSINESS_MISMATCH' USING ERRCODE='42501'; END IF;
 ELSE
  IF _pay_center_id IS NOT NULL THEN RAISE EXCEPTION 'INVALID_PAYMENT_SOURCE'; END IF;
  IF e.platform_role<>'org_admin' AND NOT coalesce(e.can_spend_company_credits,false) THEN RAISE EXCEPTION 'COMPANY_SPENDING_NOT_AUTHORIZED' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN public.business_wallet_balance(_business_id,_pay_center_id);
END $$;
REVOKE ALL ON FUNCTION public.vulture_wallet_balance(uuid,uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.vulture_wallet_balance(uuid,uuid,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.bill_vulture_intake() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rate numeric; balance numeric; employee uuid; result jsonb; ref text;
BEGIN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'SERVER_INTAKE_REQUIRED' USING ERRCODE='42501'; END IF;
 IF NEW.business_id IS NULL THEN RAISE EXCEPTION 'BUSINESS_ATTRIBUTION_REQUIRED'; END IF;
 SELECT vulture_rate INTO rate FROM public.businesses WHERE id=NEW.business_id AND vulture_provisioned;
 IF rate IS NULL OR rate<0 THEN RAISE EXCEPTION 'NOT_PROVISIONED'; END IF;
 IF NEW.billing_source='personal' THEN PERFORM pg_advisory_xact_lock(hashtext('synapse_ledger:'||NEW.tenant_id::text));
 ELSE PERFORM pg_advisory_xact_lock(hashtext('bizwallet:'||NEW.business_id::text)); END IF;
 balance:=public.vulture_wallet_balance(NEW.tenant_id,NEW.business_id,NEW.billing_source,NEW.pay_center_id);
 IF balance<rate THEN RAISE EXCEPTION 'INSUFFICIENT_CREDITS' USING ERRCODE='P0001'; END IF;
 ref:='vulture:'||NEW.id::text;
 IF rate=0 THEN RETURN NEW; END IF;
 IF NEW.billing_source='personal' THEN
  result:=public.charge_service_usage(NEW.tenant_id,'vulture',1,ref,'The Vulture intake batch');
  IF result->>'status' NOT IN ('charged','already_charged','no_charge') THEN RAISE EXCEPTION 'VULTURE_CHARGE_FAILED'; END IF;
 ELSE
  SELECT id INTO employee FROM public.employees WHERE business_id=NEW.business_id AND user_id=NEW.tenant_id AND status='active' AND NOT coalesce(is_ephemeral,false) LIMIT 1;
  INSERT INTO public.business_credit_ledger(business_id,pay_center_id,employee_id,amount,entry_type,description,reference_id,created_by)
  VALUES(NEW.business_id,NEW.pay_center_id,employee,-round(rate,4),'USAGE_CONSUMPTION','The Vulture intake batch ('||NEW.record_count||' records)',ref,NEW.tenant_id);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.bill_vulture_intake() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.bill_vulture_intake() TO service_role;
CREATE TRIGGER vulture_atomic_billing AFTER INSERT ON public.vulture_ledger FOR EACH ROW EXECUTE FUNCTION public.bill_vulture_intake();