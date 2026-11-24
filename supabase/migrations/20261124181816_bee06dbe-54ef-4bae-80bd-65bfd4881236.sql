CREATE OR REPLACE FUNCTION public.get_synapse_balance(uid uuid)
 RETURNS numeric LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
BEGIN
  RETURN (
    SELECT COALESCE(SUM(amount), 0)
    FROM public.synapse_credit_ledger
    WHERE user_id = uid
      AND status IN ('settled'::public.idia_transaction_status, 'completed'::public.idia_transaction_status)
      AND transaction_type IN ('synapse_purchase','deposit','fee','free_compute','internal_deposit')
  );
END;
$function$;
GRANT EXECUTE ON FUNCTION public.get_synapse_balance(uuid) TO authenticated, service_role;