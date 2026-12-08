CREATE OR REPLACE FUNCTION public.staged_marketplace_aggregates()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  WITH owners AS (
    SELECT DISTINCT aca_hash_key, platform_guid FROM public.user_aca_records
    WHERE aca_hash_key IS NOT NULL AND platform_guid IS NOT NULL
      AND platform_guid <> '00000000-0000-0000-0000-000000000000'::uuid
  ),
  h AS (SELECT DISTINCT o.platform_guid FROM public.staged_health_data s JOIN owners o USING (aca_hash_key)),
  l AS (SELECT DISTINCT o.platform_guid FROM public.staged_lifestyle_data s JOIN owners o USING (aca_hash_key)),
  f AS (SELECT DISTINCT o.platform_guid FROM public.staged_ford_data s JOIN owners o USING (aca_hash_key))
  SELECT jsonb_build_object(
    'distinct_individuals', (SELECT count(*) FROM (SELECT platform_guid FROM h UNION SELECT platform_guid FROM l UNION SELECT platform_guid FROM f) u),
    'health', (
      SELECT jsonb_build_object(
        'scope', 'ecosystem', 'count', count(*),
        'totals', jsonb_build_object(
          'steps', COALESCE(sum(steps_count), 0),
          'duration_seconds', COALESCE(sum(duration_seconds), 0),
          'active_energy_kcal', COALESCE(sum(active_energy_kcal), 0),
          'basal_energy_kcal', COALESCE(sum(basal_energy_kcal), 0),
          'avg_quality', round(avg(data_quality_score)::numeric, 4),
          'avg_heart_rate', round(avg(heart_rate)::numeric, 2),
          'avg_resting_hr', round(avg(resting_heart_rate)::numeric, 2),
          'max_heart_rate', max(heart_rate),
          'min_heart_rate', min(heart_rate),
          'avg_blood_oxygen', round(avg(blood_oxygen_percentage)::numeric, 2),
          'avg_vo2_max', round(avg(vo2_max)::numeric, 2),
          'contributors', count(DISTINCT aca_hash_key),
          'consent_records', count(DISTINCT aca_hash_key),
          'individuals', (SELECT count(*) FROM h)
        ),
        'range', jsonb_build_object('min_processed_at', min(processed_at), 'max_processed_at', max(processed_at))
      ) FROM public.staged_health_data
    ),
    'lifestyle', (
      SELECT jsonb_build_object(
        'scope', 'ecosystem', 'count', count(*),
        'totals', jsonb_build_object(
          'session_duration', COALESCE(sum(session_duration), 0),
          'avg_quality', round(avg(data_quality_score)::numeric, 4),
          'event_types', count(DISTINCT event_type),
          'event_categories', count(DISTINCT event_category),
          'contributors', count(DISTINCT aca_hash_key),
          'consent_records', count(DISTINCT aca_hash_key),
          'individuals', (SELECT count(*) FROM l)
        ),
        'range', jsonb_build_object('min_processed_at', min(processed_at), 'max_processed_at', max(processed_at))
      ) FROM public.staged_lifestyle_data
    ),
    'ford', (
      SELECT jsonb_build_object(
        'scope', 'ecosystem', 'count', count(*),
        'totals', jsonb_build_object(
          'metric_types', count(DISTINCT metric_type),
          'vehicles', count(DISTINCT vehicle_id),
          'avg_metric_value', round(avg(metric_value)::numeric, 4),
          'sum_metric_value', COALESCE(sum(metric_value), 0),
          'max_odometer', max(odometer),
          'contributors', count(DISTINCT aca_hash_key),
          'consent_records', count(DISTINCT aca_hash_key),
          'individuals', (SELECT count(*) FROM f)
        ),
        'range', jsonb_build_object('min_processed_at', min(processed_at), 'max_processed_at', max(processed_at),
          'min_recorded_at', min(recorded_at), 'max_recorded_at', max(recorded_at))
      ) FROM public.staged_ford_data
    )
  )
$function$;