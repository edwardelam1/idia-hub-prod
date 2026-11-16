export type ReportRow = Record<string, string | number | null>;
export interface ReportFilters {
  search: string; streams: string[]; subjects?: string[]; start: string; end: string;
  numeric: Record<string, { min: string; max: string }>;
}
export const emptyReportFilters = (): ReportFilters => ({ search: '', streams: [], subjects: [], start: '', end: '', numeric: {} });
export const columnLabel = (key: string) => key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
export const rowStream = (row: ReportRow) => String(row.activity_type ?? row.event_type ?? row.metric_type ?? '');
export function reportColumns(rows: ReportRow[]) {
  return Array.from(new Set(rows.flatMap(row => Object.keys(row))));
}
export function numericColumns(rows: ReportRow[]) {
  return reportColumns(rows).filter(key => rows.some(row => typeof row[key] === 'number'));
}
export function filterReport(rows: ReportRow[], filters: ReportFilters, sort?: { key: string; descending: boolean }) {
  const search = filters.search.trim().toLowerCase();
  const result = rows.filter(row => {
    if (search && !Object.values(row).some(v => v != null && String(v).toLowerCase().includes(search))) return false;
    if (filters.streams.length && !filters.streams.includes(rowStream(row))) return false;
    if (filters.subjects?.length && !filters.subjects.includes(String(row.subject_id ?? ''))) return false;
    const date = String(row.recorded_at ?? row.created_at ?? '').slice(0, 10);
    if ((filters.start || filters.end) && !date) return false;
    if (filters.start && date < filters.start || filters.end && date > filters.end) return false;
    return Object.entries(filters.numeric).every(([key, range]) => {
      if (!range.min && !range.max) return true;
      const v = row[key];
      return typeof v === 'number' && (range.min === '' || v >= Number(range.min)) && (range.max === '' || v <= Number(range.max));
    });
  });
  if (sort) result.sort((a, b) => {
    const av = a[sort.key], bv = b[sort.key];
    if (av == null) return bv == null ? 0 : 1;
    if (bv == null) return -1;
    const order = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
    return sort.descending ? -order : order;
  });
  return result;
}
export function summarizeReport(rows: ReportRow[]) {
  return numericColumns(rows).map(key => {
    const values = rows.map(r => r[key]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    return { key, count: values.length, average: values.reduce((a, b) => a + b, 0) / values.length };
  });
}
export function cohortSummary(rows: ReportRow[]) {
  const attributed = rows.filter(row => typeof row.subject_id === 'string' && row.subject_id.length > 0);
  const contributors = new Set(attributed.map(row => row.subject_id)).size;
  const unknownRecords = rows.length - attributed.length;
  return { contributors, unknownRecords, recordsPerContributor: contributors ? attributed.length / contributors : null,
    classification: unknownRecords || !rows.length ? 'Incomplete contributor attribution'
      : contributors === 1 ? 'Single-contributor dataset' : 'Multi-contributor dataset' };
}
export async function readReportPages(fetchPage: (offset: number) => Promise<{ records: ReportRow[]; has_more: boolean; next_offset: number }>, onProgress: (rows: ReportRow[]) => void, cancelled: () => boolean) {
  let offset = 0;
  const rows: ReportRow[] = [];
  while (!cancelled()) {
    const page = await fetchPage(offset);
    if (cancelled()) return;
    rows.push(...page.records);
    onProgress([...rows]);
    if (!page.has_more) return;
    if (!Number.isInteger(page.next_offset) || page.next_offset <= offset) throw new Error('The report returned an invalid next page.');
    offset = page.next_offset;
  }
}