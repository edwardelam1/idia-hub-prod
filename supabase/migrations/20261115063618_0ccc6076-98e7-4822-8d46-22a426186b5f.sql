CREATE TABLE public.business_gateway_state (
  business_id uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE CASCADE,
  is_open boolean NOT NULL DEFAULT true,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.business_gateway_state TO authenticated;
GRANT ALL ON public.business_gateway_state TO service_role;
ALTER TABLE public.business_gateway_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read their company gateway" ON public.business_gateway_state
  FOR SELECT TO authenticated USING (public.has_business_access(business_id));

CREATE OR REPLACE FUNCTION public.set_business_gateway(_business_id uuid, _open boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_aal2() THEN RAISE EXCEPTION 'MFA_REQUIRED'; END IF;
  IF NOT public.can_manage_vulture_nodes(auth.uid(), _business_id) THEN RAISE EXCEPTION 'NOT_AUTHORIZED'; END IF;
  INSERT INTO public.business_gateway_state(business_id, is_open, updated_by, updated_at)
  VALUES (_business_id, _open, auth.uid(), now())
  ON CONFLICT (business_id) DO UPDATE SET is_open = EXCLUDED.is_open, updated_by = EXCLUDED.updated_by, updated_at = now();
  INSERT INTO public.security_events(event_type, severity, description, metadata)
  VALUES ('vulture_gateway_change', 'info', CASE WHEN _open THEN 'Company mesh gateway opened' ELSE 'Company mesh gateway sealed' END,
          jsonb_build_object('business_id', _business_id, 'actor', auth.uid(), 'is_open', _open));
  RETURN _open;
END $$;
REVOKE ALL ON FUNCTION public.set_business_gateway(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_business_gateway(uuid, boolean) TO authenticated;

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS cdla_version text,
  ADD COLUMN IF NOT EXISTS cdla_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS cdla_signatory_user_id uuid,
  ADD COLUMN IF NOT EXISTS cdla_signatory_idia_key uuid,
  ADD COLUMN IF NOT EXISTS cdla_signatory_title text,
  ADD COLUMN IF NOT EXISTS buyer_industries text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS buyer_latency public.buyer_latency_type,
  ADD COLUMN IF NOT EXISTS buyer_destination text;

CREATE OR REPLACE FUNCTION public.guard_business_cdla()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_setting('app.cdla_signing', true) = 'on' OR auth.role() = 'service_role' THEN RETURN NEW; END IF;
  IF NEW.cdla_version IS DISTINCT FROM OLD.cdla_version OR NEW.cdla_accepted_at IS DISTINCT FROM OLD.cdla_accepted_at
     OR NEW.cdla_signatory_user_id IS DISTINCT FROM OLD.cdla_signatory_user_id
     OR NEW.cdla_signatory_idia_key IS DISTINCT FROM OLD.cdla_signatory_idia_key
     OR NEW.cdla_signatory_title IS DISTINCT FROM OLD.cdla_signatory_title THEN
    RAISE EXCEPTION 'CDLA_FIELDS_PROTECTED';
  END IF;
  IF NEW.buyer_destination IS NOT NULL AND NEW.buyer_destination NOT IN ('s3_iceberg','protocol_webhook','lora_mesh') THEN
    RAISE EXCEPTION 'INVALID_DESTINATION';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_guard_business_cdla ON public.businesses;
CREATE TRIGGER trg_guard_business_cdla BEFORE UPDATE ON public.businesses FOR EACH ROW EXECUTE FUNCTION public.guard_business_cdla();

CREATE OR REPLACE FUNCTION public.execute_business_cdla(_business_id uuid, _version text, _title text)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE k uuid; ts timestamptz := now();
BEGIN
  IF NOT public.is_org_admin(_business_id) THEN RAISE EXCEPTION 'NOT_ORG_ADMIN'; END IF;
  IF coalesce(length(trim(_title)),0) NOT BETWEEN 2 AND 80 THEN RAISE EXCEPTION 'INVALID_TITLE'; END IF;
  IF coalesce(length(trim(_version)),0) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'INVALID_VERSION'; END IF;
  SELECT platform_guid INTO k FROM public.profiles WHERE id = auth.uid();
  IF k IS NULL THEN RAISE EXCEPTION 'IDIA_KEY_MISSING'; END IF;
  PERFORM set_config('app.cdla_signing', 'on', true);
  UPDATE public.businesses SET cdla_version = trim(_version), cdla_accepted_at = ts,
    cdla_signatory_user_id = auth.uid(), cdla_signatory_idia_key = k, cdla_signatory_title = trim(_title)
  WHERE id = _business_id;
  PERFORM set_config('app.cdla_signing', 'off', true);
  RETURN ts;
END $$;
REVOKE ALL ON FUNCTION public.execute_business_cdla(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.execute_business_cdla(uuid, text, text) TO authenticated;