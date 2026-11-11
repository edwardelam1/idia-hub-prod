CREATE OR REPLACE VIEW public.lidd_extraction_events WITH (security_invoker = true) AS
  SELECT id, extractor_id, citizen_guid, synapse_credit_cost, payment_status, extraction_timestamp, created_at, aca_hash_key
  FROM public.trust_extraction_events;
GRANT SELECT, INSERT, UPDATE ON public.lidd_extraction_events TO authenticated;
GRANT ALL ON public.lidd_extraction_events TO service_role;

CREATE OR REPLACE FUNCTION public.mirror_anon_table_exposure(_tables text[])
RETURNS TABLE(table_name text, blocked boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t,
    NOT has_table_privilege('anon', format('public.%I', t), 'SELECT')
    OR (c.relrowsecurity AND NOT EXISTS (
      SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=t
        AND p.cmd IN ('SELECT','ALL') AND (p.roles && ARRAY['anon','public']::name[])))
  FROM unnest(_tables) t
  JOIN pg_class c ON c.relname = t AND c.relnamespace = 'public'::regnamespace AND c.relkind='r';
$$;
REVOKE ALL ON FUNCTION public.mirror_anon_table_exposure(text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mirror_anon_table_exposure(text[]) TO service_role;