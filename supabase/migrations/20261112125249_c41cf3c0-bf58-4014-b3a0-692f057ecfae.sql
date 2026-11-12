CREATE TABLE public.security_threat_observations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 ledger_id uuid NOT NULL REFERENCES public.vulture_ledger(id),
 event_index integer NOT NULL,
 observation_kind text NOT NULL,
 agent_name text NOT NULL,
 action_type text,
 severity text NOT NULL,
 signals jsonb NOT NULL,
 observed_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(ledger_id,event_index)
);
GRANT ALL ON public.security_threat_observations TO service_role;
ALTER TABLE public.security_threat_observations ENABLE ROW LEVEL SECURITY;
CREATE INDEX security_threat_observations_kind_time ON public.security_threat_observations(observation_kind,observed_at DESC);
CREATE FUNCTION public.guard_security_threat_observation() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Security observations are append-only'; END IF;
 IF NEW.event_index < 0 OR NEW.observation_kind NOT IN ('intent','transaction','nonce','liquidity','cross_chain','threat_intelligence') OR NEW.agent_name NOT IN ('crazy_gatekeeper','crazy_shield','crazy_oracle','crazy_sentinel','crazy_guardian','crazy_hunter') OR NEW.severity NOT IN ('low','medium','high','critical') OR jsonb_typeof(NEW.signals) <> 'object' THEN RAISE EXCEPTION 'Invalid security observation'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.vulture_ledger WHERE id=NEW.ledger_id AND source='mesh' AND NOT cjis_isolated) THEN RAISE EXCEPTION 'A non-isolated mesh receipt is required'; END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.guard_security_threat_observation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER guard_security_threat_observation BEFORE INSERT OR UPDATE OR DELETE ON public.security_threat_observations FOR EACH ROW EXECUTE FUNCTION public.guard_security_threat_observation();
CREATE FUNCTION public.record_security_threat_observation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NEW.action_type IS NOT NULL THEN
 INSERT INTO public.security_events(agent_name,action_type,severity,result_data,timestamp)
 VALUES(NEW.agent_name,NEW.action_type,NEW.severity,jsonb_build_object('signals',NEW.signals,'observation_only',true,'source_ledger_id',NEW.ledger_id,'observation_id',NEW.id),NEW.observed_at);
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.record_security_threat_observation() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER record_security_threat_observation AFTER INSERT ON public.security_threat_observations FOR EACH ROW EXECUTE FUNCTION public.record_security_threat_observation();
CREATE FUNCTION public.get_security_defense_coverage() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT CASE WHEN auth.uid() IS NULL THEN '[]'::jsonb ELSE coalesce(jsonb_agg(jsonb_build_object('kind',kind,'last_observed_at',last_seen,'mode','observation_only')),'[]'::jsonb) END FROM (
 SELECT observation_kind AS kind,max(observed_at) AS last_seen FROM public.security_threat_observations GROUP BY observation_kind
 ) coverage;
$$;
REVOKE ALL ON FUNCTION public.get_security_defense_coverage() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_security_defense_coverage() TO authenticated,service_role;