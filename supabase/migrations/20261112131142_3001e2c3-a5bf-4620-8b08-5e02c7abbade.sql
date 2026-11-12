CREATE TABLE public.security_observation_nodes (
 node_id uuid PRIMARY KEY REFERENCES public.mesh_nodes(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.security_observation_nodes TO service_role;
ALTER TABLE public.security_observation_nodes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Trusted server manages security producers" ON public.security_observation_nodes FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE TRIGGER security_observation_nodes_touch BEFORE UPDATE ON public.security_observation_nodes FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE OR REPLACE FUNCTION public.guard_security_threat_observation() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
 IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'Security observations are append-only'; END IF;
 IF NEW.event_index < 0 OR NEW.observation_kind NOT IN ('intent','transaction','nonce','liquidity','cross_chain','threat_intelligence') OR NEW.agent_name NOT IN ('crazy_gatekeeper','crazy_shield','crazy_oracle','crazy_sentinel','crazy_guardian','crazy_hunter') OR NEW.severity NOT IN ('low','medium','high','critical') OR jsonb_typeof(NEW.signals) <> 'object' THEN RAISE EXCEPTION 'Invalid security observation'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.vulture_ledger l JOIN public.mesh_nodes n ON n.node_id=l.node_id JOIN public.security_observation_nodes s ON s.node_id=n.id WHERE l.id=NEW.ledger_id AND l.source='mesh' AND NOT l.cjis_isolated AND n.status='active') THEN RAISE EXCEPTION 'A registered security node receipt is required'; END IF;
 RETURN NEW;
END; $$;