import { expect, test } from 'bun:test';
import { emptyReportFilters, filterReport, readReportPages, summarizeReport, type ReportRow } from '../src/lib/report-grid';
import { bundleChargeContract } from '../supabase/functions/_shared/bundle-charge';
import { priceSelection } from '../supabase/functions/_shared/stream-pricing';
import { creditNotificationAmount } from '../src/lib/credit-notification';

test('a bundle listed at 3 credits sends an exact 3 credit contract, not the dynamic 1 credit fee', () => {
  expect(bundleChargeContract(priceSelection({ energy: 86 }, 3).price).fixed_fee_cr).toBe(3);
});
test('partial stream purchase uses its server-calculated share', () => {
  expect(bundleChargeContract(priceSelection({ energy: 20, steps: 10 }, 3, ['energy']).price).fixed_fee_cr).toBe(2);
});
test('invalid or free selections cannot accidentally invoke dynamic paid billing', () => {
  expect(() => bundleChargeContract(0)).toThrow();
  expect(() => bundleChargeContract(NaN)).toThrow();
});
test('notifications show the actual 3 credit debit for personal and company purchases', () => {
  expect(creditNotificationAmount(-3, {})).toBe(-3);
  expect(creditNotificationAmount(0, { pay_center_id: 'department', company_credit_amount: -3 })).toBe(-3);
});
const rows: ReportRow[] = [
  { id: 'a', activity_type: 'energy', created_at: '2026-11-16T23:59:00Z', heart_rate: 80 },
  { id: 'b', activity_type: 'steps', created_at: '2026-11-15T01:00:00Z', heart_rate: 90 },
  { id: 'c', activity_type: 'energy', created_at: '2026-11-16T04:00:00Z', heart_rate: null },
];
test('stream, search, inclusive date and numeric filters combine without treating missing measurements as zero', () => {
  expect(filterReport(rows, { search: 'energy', streams: ['energy'], start: '2026-11-16', end: '2026-11-16', numeric: { heart_rate: { min: '75', max: '85' } } }).map(r => r.id)).toEqual(['a']);
});
test('sorting is numeric with nulls last and does not mutate purchased rows', () => {
  expect(filterReport(rows, emptyReportFilters(), { key: 'heart_rate', descending: true }).map(r => r.id)).toEqual(['b', 'a', 'c']);
  expect(rows.map(r => r.id)).toEqual(['a', 'b', 'c']);
});
test('averages count only genuinely measured values', () => {
  expect(summarizeReport(rows).find(s => s.key === 'heart_rate')).toEqual({ key: 'heart_rate', average: 85, count: 2 });
});
test('report paging retains records beyond 1000 and consumes the exact next cursor', async () => {
  const offsets: number[] = []; let result: ReportRow[] = [];
  await readReportPages(async offset => {
    offsets.push(offset);
    return { records: Array.from({ length: 200 }, (_, i) => ({ id: String(offset + i) })), has_more: offset < 1000, next_offset: offset + 200 };
  }, rows => { result = rows; }, () => false);
  expect(offsets).toEqual([0, 200, 400, 600, 800, 1000]);
  expect(result.length).toBe(1200);
});
test('invalid next cursor fails instead of an endless loop', async () => {
  expect(readReportPages(async () => ({ records: [], has_more: true, next_offset: 0 }), () => {}, () => false)).rejects.toThrow();
});