CREATE OR REPLACE FUNCTION public.set_business_gateway(_business_id uuid, _open boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_aal2() THEN RAISE EXCEPTION 'MFA_REQUIRED'; END IF;
  IF NOT public.can_manage_vulture_nodes(auth.uid(), _business_id) THEN RAISE EXCEPTION 'NOT_AUTHORIZED'; END IF;
  INSERT INTO public.business_gateway_state(business_id, is_open, updated_by, updated_at)
  VALUES (_business_id, _open, auth.uid(), now())
  ON CONFLICT (business_id) DO UPDATE SET is_open = EXCLUDED.is_open, updated_by = EXCLUDED.updated_by, updated_at = now();
  INSERT INTO public.security_events(agent_name, action_type, result_data, severity, "timestamp")
  VALUES ('Guardian', CASE WHEN _open THEN 'vulture_gateway_opened' ELSE 'vulture_gateway_sealed' END,
          jsonb_build_object('business_id', _business_id, 'actor', auth.uid(), 'is_open', _open), 'info', now());
  RETURN _open;
END $$;