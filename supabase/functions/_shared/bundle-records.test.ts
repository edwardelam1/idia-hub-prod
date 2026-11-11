import { describe, test, expect } from 'bun:test';
import { publicRecord, receiptMatches, SAFE_HEALTH_MEASUREMENTS, SAFE_SOURCE_COLUMNS } from './bundle-records';

describe('Source-specific dataset projections', () => {
  test('health selects all 22 health measurements without lifestyle or vehicle columns', () => {
    expect(SAFE_HEALTH_MEASUREMENTS).toHaveLength(22);
    expect(SAFE_SOURCE_COLUMNS.staged_health_data).toEqual(['activity_type', 'created_at', ...SAFE_HEALTH_MEASUREMENTS]);
    for (const column of ['session_duration', 'metric_value', 'odometer']) {
      expect(SAFE_SOURCE_COLUMNS.staged_health_data).not.toContain(column);
    }
  });
  test('lifestyle selects only its safe source columns', () => {
    expect(SAFE_SOURCE_COLUMNS.staged_lifestyle_data).toEqual(['event_type', 'created_at', 'session_duration']);
  });
  test('vehicle selects only its safe source columns', () => {
    expect(SAFE_SOURCE_COLUMNS.staged_ford_data).toEqual(['metric_type', 'recorded_at', 'metric_value', 'odometer']);
  });
});

describe('Purchased measurement privacy', () => {
  test('retains actual measurements but never identifiers or nested payloads', () => {
    const record = publicRecord({ heart_rate: 72, steps_count: 180, user_id: 'private', platform_guid: 'private',
      aca_hash_key: 'private', payload: { email: 'private' }, gps_location: { latitude: 1 } }, 0);
    expect(record).toEqual({ id: 'RECORD_1', heart_rate: 72, steps_count: 180 });
  });
  test('requires receipt ownership', () => {
    expect(receiptMatches({ user_id: 'other', egress_type: 'MARKETPLACE_BUNDLE_ACCESS', metadata: { bundle_id: 'bundle' } }, 'buyer', 'bundle')).toBe(false);
  });
  test('rejects a receipt for another bundle', () => {
    expect(receiptMatches({ user_id: 'buyer', egress_type: 'MARKETPLACE_BUNDLE_ACCESS', metadata: { bundle_id: 'other' } }, 'buyer', 'bundle')).toBe(false);
  });
  test('accepts an owner-matched marketplace receipt', () => {
    expect(receiptMatches({ user_id: 'buyer', egress_type: 'MARKETPLACE_BUNDLE_ACCESS', metadata: { bundle_id: 'bundle' } }, 'buyer', 'bundle')).toBe(true);
  });
});