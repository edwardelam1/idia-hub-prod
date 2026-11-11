CREATE OR REPLACE FUNCTION public.bundle_measurement_label(value text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$ SELECT CASE value WHEN 'basalEnergy' THEN 'Resting Energy' WHEN 'calories' THEN 'Calories Burned' WHEN 'activeEnergy' THEN 'Active Energy' WHEN 'steps' THEN 'Step Counts' WHEN 'walkingSpeed' THEN 'Walking Speed' WHEN 'stepLength' THEN 'Step Length' WHEN 'doubleSupport' THEN 'Walking Balance' WHEN 'walkingAsymmetry' THEN 'Walking Asymmetry' WHEN 'walkingSteadiness' THEN 'Walking Stability' WHEN 'heartRate' THEN 'Heart Rate' WHEN 'hrv' THEN 'Heart Rate Variability' WHEN 'restingHeartRate' THEN 'Resting Heart Rate' WHEN 'bloodOxygen' THEN 'Blood Oxygen' WHEN 'respiratoryRate' THEN 'Breathing Rate' WHEN 'bloodPressure' THEN 'Blood Pressure' WHEN 'vo2max' THEN 'Aerobic Capacity' WHEN 'noiseLevel' THEN 'Noise Exposure' WHEN 'uvExposure' THEN 'UV Exposure' WHEN 'bodyTemperature' THEN 'Body Temperature' WHEN 'sleepAnalysis' THEN 'Sleep Stages' WHEN 'lifestyle' THEN 'Lifestyle Activity' ELSE initcap(regexp_replace(regexp_replace(value, '([a-z])([A-Z])', '\1 \2', 'g'), '[._-]+', ' ', 'g')) END $$;
CREATE OR REPLACE FUNCTION public.normalize_bundle_presentation() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE labels text[]; subject text; window_name text; record_count bigint; contributors integer;
BEGIN
 IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Bundle identity must be retained. Archive using is_active=false instead.'; END IF;
 SELECT array_agg(public.bundle_measurement_label(key) ORDER BY key) INTO labels FROM jsonb_each_text(COALESCE(NEW.data_json->'activity_mix','{}'::jsonb)) WHERE value::numeric > 0;
 subject := COALESCE(array_to_string(labels[1:3], ' & '), public.bundle_measurement_label(regexp_replace(NEW.category, '^[^.]+\.', '')));
 IF cardinality(labels) > 3 THEN subject := subject || ' & More'; END IF;
 window_name := CASE NEW.window_key WHEN '24h' THEN 'Last 24 Hours' WHEN '7d' THEN 'Last 7 Days' WHEN '30d' THEN 'Last 30 Days' ELSE 'All Time' END;
 record_count := COALESCE((NEW.data_json->>'record_count')::bigint,0);
 contributors := COALESCE(NEW.participant_count,0);
 NEW.title := subject || ' — ' || window_name;
 NEW.description := record_count::text || ' records covering ' || COALESCE(array_to_string(labels, ', '),subject) || ' in the ' || lower(window_name) || ' snapshot.';
 IF contributors > 0 THEN NEW.description := NEW.description || ' From ' || contributors::text || ' contributor' || CASE WHEN contributors=1 THEN '' ELSE 's' END || '.'; END IF;
 IF contributors=1 THEN NEW.description := NEW.description || ' This is a single-contributor dataset, not a population sample.'; END IF;
 NEW.data_points := COALESCE(labels,ARRAY[]::text[]);
 IF record_count < 10 OR NEW.price IS NULL OR NEW.price <= 0 OR cardinality(labels) IS NULL THEN NEW.is_active := false; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER marketplace_bundle_presentation_guard BEFORE INSERT OR UPDATE OR DELETE ON public.marketplace_bundles FOR EACH ROW EXECUTE FUNCTION public.normalize_bundle_presentation();
UPDATE public.marketplace_bundles SET title=title;
WITH ranked AS (SELECT bundle_id,row_number() OVER (PARTITION BY category,window_key ORDER BY created_at DESC,bundle_id) AS rn FROM public.marketplace_bundles WHERE is_active) UPDATE public.marketplace_bundles SET is_active=false WHERE bundle_id IN (SELECT bundle_id FROM ranked WHERE rn>1);
CREATE UNIQUE INDEX marketplace_one_active_category_window ON public.marketplace_bundles(category,window_key) WHERE is_active;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.marketplace_bundles WHERE is_active AND (title ~* 'health\.' OR COALESCE((data_json->>'record_count')::bigint,0)<10)) THEN RAISE EXCEPTION 'Bundle publication regression'; END IF; END $$;