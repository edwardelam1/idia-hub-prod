CREATE OR REPLACE FUNCTION distribution.trigger_processor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_key text := public.get_service_role_key();
BEGIN
  IF v_key IS NULL THEN
    RAISE WARNING '[Distribution.Dispatch] service key not configured; queued rows stay pending';
    RETURN NEW;
  END IF;
  PERFORM net.http_post(
    url := 'https://zxyngqciipcvveigrzqt.supabase.co/functions/v1/idia-distribution-processor',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION distribution.trigger_processor() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'usdc-reconcile-5min';