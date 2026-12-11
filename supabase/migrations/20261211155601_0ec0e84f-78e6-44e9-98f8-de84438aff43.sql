CREATE TABLE public.virtuous_cycle_impacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  reference_id text NOT NULL,
  buyer_type text NOT NULL DEFAULT 'individual',
  buyer_industries text[] NOT NULL DEFAULT '{}',
  buyer_role text,
  data_category text NOT NULL DEFAULT 'health',
  intent_type text,
  potential_uses text[] NOT NULL DEFAULT '{}',
  impact_summary text NOT NULL,
  payout_amount numeric(18,4),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, reference_id)
);
GRANT SELECT ON public.virtuous_cycle_impacts TO authenticated;
GRANT ALL ON public.virtuous_cycle_impacts TO service_role;
ALTER TABLE public.virtuous_cycle_impacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their impacts" ON public.virtuous_cycle_impacts FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE INDEX virtuous_cycle_impacts_user_created ON public.virtuous_cycle_impacts (user_id, created_at DESC);
ALTER PUBLICATION supabase_realtime ADD TABLE public.virtuous_cycle_impacts;