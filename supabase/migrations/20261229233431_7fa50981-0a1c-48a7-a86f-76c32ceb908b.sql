-- idia-circular-settlement now authorizes a call by claiming the pending row it names,
-- so the trigger no longer needs (or stores) the service key.
CREATE OR REPLACE FUNCTION public.fn_dispatch_settlement_queue()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM net.http_post(
    url := 'https://zxyngqciipcvveigrzqt.supabase.co/functions/v1/idia-circular-settlement',
    headers := jsonb_build_object('Content-Type', 'application/json'),
    body := jsonb_build_object(
      'type', TG_OP,
      'table', TG_TABLE_NAME,
      'schema', TG_TABLE_SCHEMA,
      'record', to_jsonb(NEW),
      'old_record', NULL
    )
  );
  RETURN NEW;
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.fn_dispatch_settlement_queue() FROM PUBLIC, anon, authenticated;

-- The queue is what authorizes payouts: only server-side code may touch it.
REVOKE ALL ON public.settlement_queue FROM anon, authenticated;
GRANT ALL ON public.settlement_queue TO service_role;