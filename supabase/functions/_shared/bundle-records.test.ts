import { describe, test, expect } from 'bun:test';
import { publicRecord, receiptMatches } from './bundle-records';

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