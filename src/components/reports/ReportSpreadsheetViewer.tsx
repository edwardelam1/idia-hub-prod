import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Columns3, Filter, Loader2, RotateCcw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { supabase } from '@/integrations/supabase/client';
import { cohortSummary, columnLabel, emptyReportFilters, filterReport, numericColumns, readReportPages, reportColumns, rowStream, summarizeReport, type ReportRow } from '@/lib/report-grid';

export default function ReportSpreadsheetViewer({ receiptId }: { receiptId: string }) {
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [filters, setFilters] = useState(emptyReportFilters);
  const [sort, setSort] = useState<{ key: string; descending: boolean }>();
  const [hidden, setHidden] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [showFilters, setShowFilters] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setRows([]); setLoading(true); setError(''); setFilters(emptyReportFilters()); setPage(1); setHidden([]); setSort(undefined);
    void readReportPages(async offset => {
      const { data, error: failure } = await supabase.functions.invoke('marketplace-bundle-data', { body: { purchase_id: receiptId, offset } });
      if (failure || data?.error) throw new Error(data?.error ?? failure?.message ?? 'Report unavailable.');
      return data;
    }, setRows, () => cancelled).catch(failure => {
      if (!cancelled) setError(failure instanceof Error ? failure.message : 'Unable to load this report.');
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [receiptId, retry]);
  useEffect(() => { setPage(1); }, [filters, sort]);
  const columns = useMemo(() => reportColumns(rows), [rows]);
  const numbers = useMemo(() => numericColumns(rows), [rows]);
  const streams = useMemo(() => [...new Set(rows.map(rowStream).filter(Boolean))], [rows]);
  const subjects = useMemo(() => [...new Set(rows.map(row => String(row.subject_id ?? '')).filter(Boolean))].sort(), [rows]);
  const cohort = useMemo(() => cohortSummary(rows), [rows]);
  const filtered = useMemo(() => filterReport(rows, filters, sort), [rows, filters, sort]);
  const summaries = useMemo(() => summarizeReport(filtered), [filtered]);
  const visible = columns.filter(key => !hidden.includes(key));
  const pages = Math.max(1, Math.ceil(filtered.length / 50));
  const current = Math.min(page, pages);
  const updateRange = (key: string, bound: 'min' | 'max', value: string) => setFilters(f => ({ ...f, numeric: { ...f.numeric, [key]: { min: '', max: '', ...f.numeric[key], [bound]: value } } }));
  return <section className="min-w-0 space-y-3" aria-label="Report spreadsheet">
    {!error && <div className="border-y py-3 space-y-2" aria-label="Contributor summary">
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <div><p className="text-xs text-muted-foreground">{loading ? 'Contributors loaded' : 'Contributors identified'}</p><p className="font-mono text-lg">{cohort.contributors || 'Unknown'}</p></div>
        <div><p className="text-xs text-muted-foreground">Records / identified contributor</p><p className="font-mono text-lg">{cohort.recordsPerContributor?.toLocaleString(undefined, { maximumFractionDigits: 2 }) ?? '—'}</p></div>
        <div><p className="text-xs text-muted-foreground">Dataset composition{loading ? ' · partial' : ''}</p><p className="text-sm">{cohort.classification}</p></div>
      </div>
      {cohort.unknownRecords > 0 && <p className="text-xs text-muted-foreground">{cohort.unknownRecords.toLocaleString()} records have unknown contributor attribution.</p>}
    </div>}
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-40 flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input aria-label="Search report" placeholder="Search report" className="pl-9" value={filters.search} onChange={e => setFilters(f => ({ ...f, search: e.target.value }))} /></div>
      <Button variant={showFilters ? 'secondary' : 'outline'} size="icon" title="Filters" aria-label="Filters" onClick={() => setShowFilters(!showFilters)}><Filter className="h-4 w-4" /></Button>
      <Popover><PopoverTrigger asChild><Button variant="outline" size="icon" aria-label="Columns" title="Columns"><Columns3 className="h-4 w-4" /></Button></PopoverTrigger><PopoverContent align="end" className="max-h-80 overflow-y-auto"><h3 className="mb-3 font-medium">Columns</h3>{columns.map(key => <label key={key} className="flex items-center gap-2 py-2 text-sm"><Checkbox checked={!hidden.includes(key)} disabled={visible.length === 1 && !hidden.includes(key)} onCheckedChange={checked => setHidden(h => checked ? h.filter(v => v !== key) : [...h, key])} />{columnLabel(key)}</label>)}</PopoverContent></Popover>
      <Button variant="ghost" size="icon" aria-label="Reset filters" title="Reset filters" onClick={() => { setFilters(emptyReportFilters()); setSort(undefined); }}><RotateCcw className="h-4 w-4" /></Button>
    </div>
    {showFilters && <div className="space-y-4 border-y py-3">
      {subjects.length > 0 && <div><h3 className="mb-2 text-xs font-medium">Subject ID</h3><div className="max-h-40 overflow-y-auto space-y-2">{subjects.map(subject => <label key={subject} className="flex min-w-0 items-start gap-2 text-xs"><Checkbox checked={filters.subjects?.includes(subject) ?? false} onCheckedChange={checked => setFilters(f => ({ ...f, subjects: checked ? [...(f.subjects ?? []), subject] : (f.subjects ?? []).filter(s => s !== subject) }))} /><span className="break-all font-mono">{subject}</span></label>)}</div></div>}
      {streams.length > 0 && <div className="flex flex-wrap gap-x-4 gap-y-2">{streams.map(stream => <label key={stream} className="flex items-center gap-2 text-sm"><Checkbox checked={filters.streams.includes(stream)} onCheckedChange={checked => setFilters(f => ({ ...f, streams: checked ? [...f.streams, stream] : f.streams.filter(s => s !== stream) }))} />{columnLabel(stream)}</label>)}</div>}
      <div className="grid grid-cols-2 gap-3"><label className="text-xs text-muted-foreground">From<Input type="date" aria-label="From date" value={filters.start} onChange={e => setFilters(f => ({ ...f, start: e.target.value }))} /></label><label className="text-xs text-muted-foreground">Through<Input type="date" aria-label="Through date" value={filters.end} onChange={e => setFilters(f => ({ ...f, end: e.target.value }))} /></label></div>
      {numbers.map(key => <div key={key}><div className="mb-1 text-xs font-medium">{columnLabel(key)}</div><div className="grid grid-cols-2 gap-3"><Input type="number" placeholder="Minimum" aria-label={`${columnLabel(key)} minimum`} value={filters.numeric[key]?.min ?? ''} onChange={e => updateRange(key, 'min', e.target.value)} /><Input type="number" placeholder="Maximum" aria-label={`${columnLabel(key)} maximum`} value={filters.numeric[key]?.max ?? ''} onChange={e => updateRange(key, 'max', e.target.value)} /></div></div>)}
      {(filters.start && filters.end && filters.start > filters.end) && <p className="text-sm text-destructive">From date must precede the end date.</p>}
    </div>}
    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><span>{filtered.length.toLocaleString()} matching / {rows.length.toLocaleString()} loaded</span>{loading && <span className="flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" />Loading measurements</span>}</div>
    {error ? <div role="alert" className="space-y-2 border-y py-6"><p className="text-sm text-destructive">{error}</p><Button variant="outline" onClick={() => setRetry(v => v + 1)}>Retry</Button></div> : <>
      {summaries.length > 0 && <div className="flex gap-5 overflow-x-auto border-y py-2">{summaries.map(s => <div key={s.key} className="shrink-0"><div className="text-xs text-muted-foreground">{columnLabel(s.key)} · average</div><div className="font-mono text-sm">{s.average.toLocaleString(undefined, { maximumFractionDigits: 2 })}<span className="ml-2 text-xs text-muted-foreground">n={s.count}</span></div></div>)}</div>}
      <div className="max-h-[32rem] w-full overflow-auto border rounded-md">
        <table className="w-full text-sm"><thead className="sticky top-0 z-10 bg-muted"><tr>{visible.map(key => <th key={key} scope="col" aria-sort={sort?.key === key ? sort.descending ? 'descending' : 'ascending' : 'none'} className="min-w-40 border-r border-b px-2 py-1 text-left"><Button variant="ghost" size="sm" className="h-auto w-full justify-between gap-3 whitespace-nowrap" onClick={() => setSort(s => ({ key, descending: s?.key === key && !s.descending }))}>{columnLabel(key)}{sort?.key === key ? sort.descending ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3" />}</Button></th>)}</tr></thead><tbody>{filtered.slice((current - 1) * 50, current * 50).map((row, index) => <tr key={`${row.id}-${index}`} className="even:bg-muted/40 hover:bg-accent">{visible.map(key => <td key={key} className="max-w-80 whitespace-nowrap border-r border-b px-4 py-2 font-mono text-xs" title={String(row[key] ?? '')}>{row[key] == null ? <span className="text-muted-foreground">—</span> : String(row[key])}</td>)}</tr>)}</tbody></table>
        {!loading && filtered.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">{rows.length ? 'No measurements match these filters.' : 'No measurements remain available for this receipt.'}</p>}
      </div>
      <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">Page {current} of {pages}</span><div className="flex gap-2"><Button variant="outline" size="icon" aria-label="Previous page" disabled={current <= 1} onClick={() => setPage(current - 1)}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" aria-label="Next page" disabled={current >= pages} onClick={() => setPage(current + 1)}><ChevronRight className="h-4 w-4" /></Button></div></div>
    </>}
  </section>;
}