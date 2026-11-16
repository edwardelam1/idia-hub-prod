import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Download, FileSpreadsheet, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { usePurchasedReports } from '@/hooks/usePurchasedReports';
import ReportSpreadsheetViewer from './ReportSpreadsheetViewer';
import { receiptExport } from '@/lib/receipt-export';

export default function MyReports() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const reports = usePurchasedReports();
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const rows = reports.data ?? [];
  const selected = rows.find(row => row.id === params.get('receipt'));
  const filtered = rows.filter(row => String(row.metadata.bundle_title ?? 'Purchased dataset').toLowerCase().includes(search.toLowerCase()));
  const downloadReceipt = () => {
    if (!selected) return;
    const text = receiptExport([{ receipt_id: selected.id, created_at: selected.created_at, record_count: selected.data_points_count,
      status: selected.on_chain_status ?? 'Unknown', anchor: selected.on_chain_status === 'anchored' ? selected.on_chain_tx_hash : null }], 'csv');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `receipt-${selected.id}.csv`; link.click(); URL.revokeObjectURL(url);
  };
  return <div className="w-full min-w-0 space-y-5 p-3 sm:p-6 text-foreground">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
      <div className="flex min-w-0 items-center gap-3"><FileSpreadsheet className="h-6 w-6 shrink-0 text-primary" /><h1 className="text-2xl font-semibold">My Reports</h1></div>
      <div className="flex gap-2"><Button variant="outline" size="icon" aria-label="Refresh reports" title="Refresh reports" onClick={() => { void reports.refetch(); }}><RefreshCw className="h-4 w-4" /></Button><Button variant="outline" onClick={() => navigate('/marketplace')}>Marketplace</Button></div>
    </header>
    {reports.isLoading && <div className="flex items-center gap-2 py-8 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading reports</div>}
    {reports.error && <div role="alert" className="text-sm text-destructive">Unable to retrieve your reports. {reports.error.message}</div>}
    {!reports.isLoading && !reports.error && !rows.length && <div className="py-12 text-center"><FileSpreadsheet className="mx-auto mb-4 h-10 w-10 text-muted-foreground" /><h2 className="mb-4 text-lg font-medium">No purchased reports yet</h2><Button onClick={() => navigate('/marketplace')}>Browse Marketplace</Button></div>}
    {rows.length > 0 && <>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground"><span><strong className="text-foreground">{rows.length}</strong> reports</span><span><strong className="text-foreground">{rows.reduce((n, r) => n + (r.data_points_count ?? 0), 0).toLocaleString()}</strong> receipt records</span><span>Latest: {new Date(rows[0].created_at).toLocaleDateString()}</span></div>
      {selected ? <>
        <div className="space-y-3 border-b pb-4"><div className="flex flex-wrap items-center justify-between gap-2"><Button variant="ghost" size="sm" onClick={() => { setParams({}); setCopied(false); }}><ArrowLeft className="mr-2 h-4 w-4" />All reports</Button><Button variant="outline" size="sm" onClick={downloadReceipt}><Download className="mr-2 h-4 w-4" />Receipt CSV</Button></div>
          <h2 className="break-words text-lg font-semibold">{String(selected.metadata.bundle_title ?? 'Purchased dataset')}</h2><p className="text-xs text-muted-foreground">Purchased {new Date(selected.created_at).toLocaleString()} · {selected.data_points_count ?? 'Unknown'} records</p>
          <details className="text-sm"><summary className="cursor-pointer font-medium"><ShieldCheck className="mr-2 inline h-4 w-4 text-primary" />Liability Shield receipt</summary><dl className="mt-3 space-y-2 text-xs"><div><dt className="text-muted-foreground">Receipt reference</dt><dd className="break-all font-mono">{selected.id}</dd></div><div><dt className="text-muted-foreground">Liability token</dt><dd className="break-all font-mono">{selected.liability_token_hash ?? 'Unavailable'}</dd></div><div><dt className="text-muted-foreground">Batch checksum</dt><dd className="break-all font-mono">{selected.batch_checksum ?? 'Unavailable'}</dd></div><div><dt className="text-muted-foreground">Chain status</dt><dd>{selected.on_chain_status ?? 'Not confirmed'}</dd></div>{selected.on_chain_status === 'anchored' && selected.on_chain_tx_hash && <div><dt className="text-muted-foreground">Verified transaction reference</dt><dd className="break-all font-mono">{selected.on_chain_tx_hash}</dd></div>}</dl><Button variant="outline" size="sm" className="mt-3" onClick={async () => { try { await navigator.clipboard.writeText(selected.id); setCopied(true); } catch { setCopied(false); } }}>{copied ? 'Copied' : 'Copy reference'}</Button></details>
          <p className="text-xs text-muted-foreground">Measurement downloads require a separate licensed Liability Shield export. Receipt CSV contains metadata only.</p>
        </div>
        <ReportSpreadsheetViewer key={selected.id} receiptId={selected.id} />
      </> : <>
        {params.get('receipt') && <p role="alert" className="text-sm text-destructive">That report is not available to this account.</p>}
        <Input aria-label="Search purchased reports" placeholder="Search purchased reports" value={search} onChange={e => setSearch(e.target.value)} />
        <div className="divide-y border-y">{filtered.map(row => <div key={row.id} className="flex min-w-0 items-center gap-3 py-3"><FileSpreadsheet className="h-5 w-5 shrink-0 text-primary" /><div className="min-w-0 flex-1"><h2 className="break-words text-sm font-medium">{String(row.metadata.bundle_title ?? 'Purchased dataset')}</h2><p className="mt-1 text-xs text-muted-foreground">{new Date(row.created_at).toLocaleDateString()} · {row.data_points_count ?? 'Unknown'} records</p></div><Button size="sm" variant="outline" onClick={() => setParams({ receipt: row.id })}>Review</Button></div>)}</div>
        {!filtered.length && <p className="text-sm text-muted-foreground">No reports match your search.</p>}
      </>}
    </>}
  </div>;
}
