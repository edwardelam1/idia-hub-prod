CREATE INDEX vulture_ledger_pay_center_idx ON public.vulture_ledger(pay_center_id);
CREATE OR REPLACE FUNCTION public.export_vulture_receipts(_ids uuid[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_aal2() THEN RAISE EXCEPTION 'Authenticator verification required' USING ERRCODE='42501'; END IF;
 IF cardinality(_ids) IS NULL OR cardinality(_ids)<1 OR cardinality(_ids)>100 THEN RAISE EXCEPTION 'Select 1 to 100 receipts'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(_ids) id WHERE NOT EXISTS(SELECT 1 FROM public.vulture_ledger v WHERE v.id=id AND v.tenant_id=auth.uid())) THEN RAISE EXCEPTION 'Receipt access denied' USING ERRCODE='42501'; END IF;
 SELECT jsonb_agg(jsonb_build_object('receipt_id',v.id,'created_at',v.created_at,'status',v.status,'record_count',v.record_count,'sanitized_hash',v.sanitized_hash,'business_id',v.business_id,'payment_source',v.billing_source,'pay_center_id',v.pay_center_id,'anchor',CASE WHEN v.status='anchored' AND b.status='confirmed' AND b.tx_hash IS NOT NULL THEN jsonb_build_object('merkle_root',b.merkle_root,'transaction_hash',b.tx_hash,'chain_id',b.chain_id,'block_number',b.block_number,'leaf_index',v.merkle_leaf_index) ELSE NULL END) ORDER BY v.created_at DESC) INTO result FROM public.vulture_ledger v LEFT JOIN public.vulture_notarization_batches b ON b.id=v.batch_id WHERE v.id=ANY(_ids) AND v.tenant_id=auth.uid();
 INSERT INTO public.security_events(agent_name,action_type,severity,result_data) VALUES('crazy_insight','vulture_receipt_export','info',jsonb_build_object('operator_id',auth.uid(),'receipt_ids',_ids,'exported_at',now()));
 RETURN coalesce(result,'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.export_vulture_receipts(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.export_vulture_receipts(uuid[]) TO authenticated;
