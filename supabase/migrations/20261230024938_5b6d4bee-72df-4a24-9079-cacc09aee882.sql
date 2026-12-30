CREATE OR REPLACE FUNCTION public.dispatch_ascension_scan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_key text := public.get_service_role_key();
BEGIN
  IF v_key IS NULL THEN
    RAISE WARNING '[AscensionScan.Dispatch] service key not configured; scan skipped for application %', NEW.id;
    RETURN NEW;
  END IF;
  PERFORM net.http_post(
    url := 'https://zxyngqciipcvveigrzqt.supabase.co/functions/v1/ascension-risk-scan',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := jsonb_build_object(
      'old_record', to_jsonb(OLD), 'record', to_jsonb(NEW),
      'type', TG_OP, 'table', TG_TABLE_NAME, 'schema', TG_TABLE_SCHEMA
    ),
    timeout_milliseconds := 5000
  );
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.dispatch_ascension_scan() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trigger_ascension_scan ON public.committee_applications;
-- The scan writes risk_score / risk_flags; ignoring them keeps it from triggering itself.
CREATE TRIGGER trigger_ascension_scan
AFTER UPDATE ON public.committee_applications
FOR EACH ROW
WHEN ((to_jsonb(NEW) - 'risk_score' - 'risk_flags') IS DISTINCT FROM (to_jsonb(OLD) - 'risk_score' - 'risk_flags'))
EXECUTE FUNCTION public.dispatch_ascension_scan();

DROP FUNCTION IF EXISTS public.fn_trigger_synapse_autonomous();

-- Self-check, always rolled back: a real change queues one scan, a score-only change queues none.
DO $$
DECLARE v_id uuid; n0 bigint; n1 bigint; n2 bigint;
BEGIN
  SELECT id INTO v_id FROM public.committee_applications LIMIT 1;
  IF v_id IS NULL THEN RETURN; END IF;
  BEGIN
    SELECT count(*) INTO n0 FROM net.http_request_queue WHERE url LIKE '%/ascension-risk-scan';
    UPDATE public.committee_applications SET risk_score = COALESCE(risk_score, 0) + 1 WHERE id = v_id;
    SELECT count(*) INTO n1 FROM net.http_request_queue WHERE url LIKE '%/ascension-risk-scan';
    UPDATE public.committee_applications SET statement_of_competence = COALESCE(statement_of_competence, '') || ' ' WHERE id = v_id;
    SELECT count(*) INTO n2 FROM net.http_request_queue WHERE url LIKE '%/ascension-risk-scan';
    RAISE EXCEPTION USING ERRCODE = 'P0999', MESSAGE = 'rollback self-check';
  EXCEPTION WHEN SQLSTATE 'P0999' THEN NULL;
  END;
  IF n1 <> n0 OR n2 <> n0 + 1 THEN
    RAISE EXCEPTION 'ascension scan self-check failed: score-only queued %, real change queued %', n1 - n0, n2 - n1;
  END IF;
END $$;