REVOKE EXECUTE ON FUNCTION public.deduct_business_credits(uuid,numeric,text,text) FROM PUBLIC,anon,authenticated;
REVOKE EXECUTE ON FUNCTION public.set_employee_credit_access(uuid,uuid,boolean,boolean) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.start_pay_center_feed_session(_owner uuid,_topic text,_pay_center_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s public.feature_feed_sessions; cost numeric; tier_name text; emp uuid;
BEGIN
 emp:=public.authorize_pay_center(_owner,_pay_center_id,'spend');
 IF NOT EXISTS(SELECT 1 FROM public.feature_feeds WHERE topic=_topic AND status='active') THEN RETURN jsonb_build_object('status','unknown_topic'); END IF;
 PERFORM pg_advisory_xact_lock(hashtext('synapse_ledger:'||_owner::text));
 SELECT * INTO s FROM public.feature_feed_sessions WHERE owner_id=_owner AND topic=_topic AND expires_at>now() ORDER BY expires_at DESC LIMIT 1;
 IF FOUND THEN RETURN jsonb_build_object('status','active','session_id',s.id,'expires_at',s.expires_at,'credits_charged',s.credits_charged,'reused',true); END IF;
 SELECT lower(tier) INTO tier_name FROM public.user_subscriptions WHERE user_id=_owner AND status='active' AND (expires_at IS NULL OR expires_at>now()) ORDER BY created_at DESC LIMIT 1;
 cost:=public.feature_feed_rate(tier_name);
 IF cost IS NULL THEN RETURN jsonb_build_object('status','tier_required'); END IF;
 INSERT INTO public.feature_feed_sessions(owner_id,topic,expires_at,credits_charged) VALUES(_owner,_topic,now()+interval '1 hour',cost) RETURNING * INTO s;
 INSERT INTO public.synapse_credit_ledger(user_id,entry_type,amount,transaction_type,status,description,reference_id,transaction_id,metadata) VALUES(_owner,'USAGE',0,'fee','settled','Feature feed hourly access: '||_topic,s.id::text,'feature-feed:'||s.id::text,jsonb_build_object('service','feature_feed','topic',_topic,'session_id',s.id,'expires_at',s.expires_at,'pay_center_id',_pay_center_id,'company_credit_amount',-cost));
 RETURN jsonb_build_object('status','active','session_id',s.id,'expires_at',s.expires_at,'credits_charged',cost,'reused',false);
END $$;
REVOKE ALL ON FUNCTION public.start_pay_center_feed_session(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.start_pay_center_feed_session(uuid,text,uuid) TO service_role;
CREATE FUNCTION public.guard_employee_credit_fields() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF NEW.can_buy_credits IS DISTINCT FROM OLD.can_buy_credits OR NEW.can_spend_company_credits IS DISTINCT FROM OLD.can_spend_company_credits OR NEW.pay_center_id IS DISTINCT FROM OLD.pay_center_id THEN
 IF auth.role() IS DISTINCT FROM 'service_role' THEN PERFORM public.require_org_admin(OLD.business_id); END IF;
 END IF; RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.guard_employee_credit_fields() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_employee_credit_fields BEFORE UPDATE ON public.employees FOR EACH ROW EXECUTE FUNCTION public.guard_employee_credit_fields();