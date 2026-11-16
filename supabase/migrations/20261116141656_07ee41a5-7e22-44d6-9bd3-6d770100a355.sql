CREATE OR REPLACE FUNCTION public.export_vulture_receipts(_ids uuid[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_aal2() THEN RAISE EXCEPTION 'Authenticator verification required' USING ERRCODE='42501'; END IF;
 IF cardinality(_ids) IS NULL OR cardinality(_ids)<1 OR cardinality(_ids)>100 THEN RAISE EXCEPTION 'Select 1 to 100 receipts'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(_ids) id WHERE NOT EXISTS(SELECT 1 FROM public.vulture_ledger v WHERE v.id=id AND v.tenant_id=auth.uid())) THEN RAISE EXCEPTION 'Receipt access denied' USING ERRCODE='42501'; END IF;
 SELECT jsonb_agg(jsonb_build_object('receipt_id',v.id,'created_at',v.created_at,'status',v.status,'record_count',v.record_count,'sanitized_hash',v.sanitized_hash,'business_id',v.business_id,'payment_source',v.billing_source,'pay_center_id',v.pay_center_id,'anchor',CASE WHEN v.status='anchored' AND b.status='anchored' AND b.tx_hash IS NOT NULL AND b.chain_id=8453 THEN jsonb_build_object('merkle_root',b.merkle_root,'transaction_hash',b.tx_hash,'chain_id',b.chain_id,'block_number',b.block_number,'leaf_index',v.merkle_leaf_index) ELSE NULL END) ORDER BY v.created_at DESC) INTO result FROM public.vulture_ledger v LEFT JOIN public.vulture_notarization_batches b ON b.id=v.batch_id WHERE v.id=ANY(_ids) AND v.tenant_id=auth.uid();
 INSERT INTO public.security_events(agent_name,action_type,severity,result_data) VALUES('crazy_insight','vulture_receipt_export','info',jsonb_build_object('operator_id',auth.uid(),'receipt_ids',_ids,'exported_at',now()));
 RETURN coalesce(result,'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.export_vulture_receipts(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.export_vulture_receipts(uuid[]) TO authenticated;
CREATE OR REPLACE FUNCTION public.bill_vulture_intake() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE rate numeric; balance numeric; employee uuid; ref text;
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
  INSERT INTO public.synapse_credit_ledger(user_id,entry_type,amount,transaction_type,status,description,reference_id,transaction_id,metadata) VALUES(NEW.tenant_id,'USAGE',-round(rate,4),'fee','settled','The Vulture intake batch',ref,ref,jsonb_build_object('service','vulture','business_id',NEW.business_id,'rate',rate,'units',1));
 ELSE
  SELECT id INTO employee FROM public.employees WHERE business_id=NEW.business_id AND user_id=NEW.tenant_id AND status='active' AND NOT coalesce(is_ephemeral,false) LIMIT 1;
  INSERT INTO public.business_credit_ledger(business_id,pay_center_id,employee_id,amount,entry_type,description,reference_id,created_by)
  VALUES(NEW.business_id,NEW.pay_center_id,employee,-round(rate,4),'USAGE_CONSUMPTION','The Vulture intake batch ('||NEW.record_count||' records)',ref,NEW.tenant_id);
 END IF;
 RETURN NEW;
END $$;