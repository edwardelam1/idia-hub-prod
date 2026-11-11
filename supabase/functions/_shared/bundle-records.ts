export const SAFE_MEASUREMENTS = [
  'active_energy_kcal', 'basal_energy_kcal', 'blood_oxygen_percentage', 'blood_pressure_diastolic',
  'blood_pressure_systolic', 'body_temperature_f', 'double_support_percentage', 'duration_seconds',
  'effort_score', 'environmental_audio_exposure_db', 'heart_rate', 'heart_rate_variability_ms',
  'respiratory_rate', 'resting_heart_rate', 'sleep_analysis_value', 'step_length_cm', 'steps_count',
  'uv_exposure_index', 'vo2_max', 'walking_asymmetry_percentage', 'walking_speed_kmh',
  'walking_steadiness_percentage', 'session_duration', 'metric_value', 'odometer',
];
/** Never pass through payloads, contributor IDs, location or nested JSON. */
export function publicRecord(row: Record<string, unknown>, index: number) {
  const result: Record<string, unknown> = { id: `RECORD_${index + 1}` };
  for (const key of ['activity_type', 'event_type', 'metric_type', 'created_at', 'recorded_at']) {
    if (typeof row[key] === 'string') result[key] = row[key];
  }
  for (const key of SAFE_MEASUREMENTS) {
    if (typeof row[key] === 'number' && Number.isFinite(row[key])) result[key] = row[key];
  }
  return result;
}
export function receiptMatches(receipt: { user_id?: string; egress_type?: string; metadata?: any }, userId: string, bundleId?: string) {
  return receipt.user_id === userId && receipt.egress_type === 'MARKETPLACE_BUNDLE_ACCESS'
    && (!bundleId || receipt.metadata?.bundle_id === bundleId);
}