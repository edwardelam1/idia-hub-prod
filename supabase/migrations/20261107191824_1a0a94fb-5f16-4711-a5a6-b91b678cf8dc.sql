CREATE OR REPLACE FUNCTION public.feature_feed_rate(_tier text)
RETURNS numeric
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
 SELECT CASE lower(_tier)
 WHEN 'analyst' THEN 5::numeric
 WHEN 'professional' THEN 5::numeric
 WHEN 'enterprise' THEN 5::numeric
 WHEN 'pure_alpha' THEN 5::numeric
 ELSE NULL::numeric END
$function$;

DO $$ BEGIN
RAISE LOG '[PHASE_START] FeatureFeed.EqualResourcePricingTests';
IF public.feature_feed_rate('analyst') IS DISTINCT FROM 5::numeric THEN RAISE EXCEPTION 'Analyst must cost 5 CR'; END IF;
IF public.feature_feed_rate('professional') IS DISTINCT FROM 5::numeric THEN RAISE EXCEPTION 'Professional must cost 5 CR'; END IF;
IF public.feature_feed_rate('enterprise') IS DISTINCT FROM 5::numeric THEN RAISE EXCEPTION 'Enterprise must cost 5 CR'; END IF;
IF public.feature_feed_rate('pure_alpha') IS DISTINCT FROM 5::numeric THEN RAISE EXCEPTION 'Legacy Pure Alpha must cost 5 CR'; END IF;
IF public.feature_feed_rate('free') IS NOT NULL THEN RAISE EXCEPTION 'Free tier must be rejected'; END IF;
IF public.feature_feed_rate(NULL) IS NOT NULL THEN RAISE EXCEPTION 'Missing tier must be rejected'; END IF;
IF public.feature_feed_rate('unknown') IS NOT NULL THEN RAISE EXCEPTION 'Unknown tier must be rejected'; END IF;
RAISE LOG '[PHASE_END] FeatureFeed.EqualResourcePricingTests passed';
END $$;