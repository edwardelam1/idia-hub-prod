import { expect, test } from 'bun:test';
import { boundedPage, purchaseRecordCount, requireExactInventory } from '../supabase/functions/_shared/bundle-inventory';
import { subjectLabel } from '../supabase/functions/_shared/bundle-subjects';
import { publicRecord } from '../supabase/functions/_shared/bundle-records';
import { cohortSummary, emptyReportFilters, filterReport } from '../src/lib/report-grid';

test('a 29-record full bundle queries and binds exactly 29 rather than 1000 records', () => {
  const target = purchaseRecordCount(29, 29, false);
  expect(target).toBe(29);
  expect(boundedPage(0, target)).toEqual([0, 28]);
  expect(requireExactInventory(Array.from({ length: 1000 }, (_, i) => String(i)), target)).toHaveLength(29);
});
test('selected streams use their own count within the full advertised ceiling', () => {
  expect(purchaseRecordCount(29, 12, true)).toBe(12);
  expect(() => purchaseRecordCount(29, 30, true)).toThrow();
});
test('short or duplicate inventory rejects before the billing handoff', () => {
  expect(() => requireExactInventory(Array.from({ length: 28 }, (_, i) => String(i)), 29)).toThrow();
  expect(() => requireExactInventory(['same', 'same'], 2)).toThrow();
});
test('large inventories end with an exact bounded page', () => {
  expect(boundedPage(1000, 1029)).toEqual([1000, 1028]);
});
test('subject IDs are stable across pages but unlinkable across receipts and contributors', async () => {
  const first = await subjectLabel('receipt-a', 'owner-a', 'test-only-secret');
  expect(first).toBe(await subjectLabel('receipt-a', 'owner-a', 'test-only-secret'));
  expect(first).not.toBe(await subjectLabel('receipt-b', 'owner-a', 'test-only-secret'));
  expect(first).not.toBe(await subjectLabel('receipt-a', 'owner-b', 'test-only-secret'));
  expect(first).not.toContain('owner-a');
  expect(await subjectLabel('receipt-a', null, 'test-only-secret')).toBeNull();
  expect(publicRecord({ platform_guid: 'owner-a', user_id: 'owner-a', aca_hash_key: 'hash', heart_rate: 72 }, 0))
    .toEqual({ id: 'RECORD_1', heart_rate: 72 });
});
test('29 measurements from one contributor are not reported as 29 people', () => {
  const rows = Array.from({ length: 29 }, (_, i) => ({ id: String(i), subject_id: 'SUBJ_one' }));
  expect(cohortSummary(rows)).toEqual({ contributors: 1, unknownRecords: 0, recordsPerContributor: 29, classification: 'Single-contributor dataset' });
});
test('multiple contributors and missing attribution remain distinct and filterable', () => {
  const rows = [{ id: '1', subject_id: 'SUBJ_a' }, { id: '2', subject_id: 'SUBJ_b' }, { id: '3', subject_id: null }];
  expect(cohortSummary(rows)).toEqual({ contributors: 2, unknownRecords: 1, recordsPerContributor: 1, classification: 'Incomplete contributor attribution' });
  expect(filterReport(rows, { ...emptyReportFilters(), subjects: ['SUBJ_a'] }).map(row => row.id)).toEqual(['1']);
});