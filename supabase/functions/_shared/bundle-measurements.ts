export const MEASUREMENT_SOURCES = ['staged_health_data', 'staged_lifestyle_data', 'staged_ford_data'] as const;
export interface MeasurementRef { id: string; aca_hash_key: string }
export interface MeasurementManifest { source: typeof MEASUREMENT_SOURCES[number]; records: MeasurementRef[] }
export function measurementManifest(value: unknown): MeasurementManifest {
  const manifest = value as MeasurementManifest | null;
  if (!manifest || !MEASUREMENT_SOURCES.includes(manifest.source) || !Array.isArray(manifest.records) || !manifest.records.length
    || manifest.records.some(row => !row || typeof row.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id)
      || typeof row.aca_hash_key !== 'string' || !row.aca_hash_key.trim())
    || new Set(manifest.records.map(row => row.id)).size !== manifest.records.length) {
    throw new Error('Rejected: Invalid measurement inventory.');
  }
  return { source: manifest.source, records: manifest.records.map(({ id, aca_hash_key }) => ({ id, aca_hash_key })) };
}
export function verifyMeasurementPage(expected: MeasurementRef[], actual: MeasurementRef[], verifiedHashes: string[]) {
  const actualById = new Map(actual.map(row => [row.id, row.aca_hash_key]));
  const hashes = new Set(verifiedHashes);
  if (expected.some(row => actualById.get(row.id) !== row.aca_hash_key || !hashes.has(row.aca_hash_key))) {
    throw new Error('Rejected: Measurement inventory could not be fully verified. No credits were charged.');
  }
}