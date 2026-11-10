import { Activity, Database, Layers, Shield, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTradingOverview } from "@/hooks/useTradingOverview";
import { relativeTime } from "@/lib/bundle-freshness";
import type { ReactNode } from "react";

const number = (value: number | null | undefined) => value == null ? "—" : value.toLocaleString();
function Row({ label, value }: { label: string; value: ReactNode }) {
  return <div className="flex items-baseline justify-between gap-3 text-xs"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-mono tabular-nums text-foreground">{value}</dd></div>;
}

export function TradingOverview() {
  const { inventory, account } = useTradingOverview();
  const data = inventory.data;
  const activity = account.data;
  const total = data?.sources.reduce((sum, source) => sum + Number(source.total_records), 0);
  const categories = new Set(data?.bundles.map((bundle) => bundle.category)).size;
  const latest = data?.bundles.map((bundle) => bundle.generated_at).filter((date): date is string => Boolean(date)).sort().slice(-1)[0];
  const sources = [
    ["Biometric", "staged_health_data"], ["Lifestyle", "staged_lifestyle_data"],
    ["Business", "staged_business_data"], ["Vehicle", "staged_ford_data"],
  ];
  const updated = Math.min(inventory.dataUpdatedAt || Infinity, account.dataUpdatedAt || Infinity);
  const busy = inventory.isFetching || account.isFetching;
  const error = inventory.error || account.error;
  const health = data?.details?.health;
  const panels = [
    { title: "Database inventory", icon: Database, headline: number(total), unit: "staged records · ecosystem", content: <>
      {sources.map(([label, source]) => <Row key={source} label={label} value={data ? number(data.sources.filter((row) => row.source === source).reduce((sum, row) => sum + Number(row.total_records), 0)) : "—"} />)}
      <Row label="Source categories" value={data ? number(data.sources.length) : "—"} />
    </> },
    { title: "Data & catalog", icon: Layers, headline: number(data?.bundles.length), unit: "active listings · ecosystem", content: <>
      <Row label="Catalog categories" value={data ? number(categories) : "—"} />
      <Row label="Available feed topics" value={number(data?.feeds.length)} />
      <Row label="Recorded steps" value={number(health?.totals?.steps)} />
      <Row label="Active energy / kcal" value={number(health?.totals?.active_energy_kcal)} />
      <Row label="Average heart rate / bpm" value={number(health?.totals?.avg_heart_rate)} />
      <Row label="Latest curation" value={latest ? relativeTime(latest) : "—"} />
    </> },
    { title: "API traffic", icon: Activity, headline: number(activity?.calls), unit: "requests · your account · 24h", content: <>
      <Row label="Active API keys" value={number(activity?.keys)} />
      <Row label="Successful responses" value={activity?.success == null ? "—" : `${activity.success.toFixed(1)}%`} />
      <Row label={activity?.sampled ? "Latency / latest 1,000" : "Average latency"} value={activity?.latency == null ? "—" : `${activity.latency} ms`} />
      <Row label="Last request" value={activity?.lastCall ? relativeTime(activity.lastCall) : "No traffic"} />
    </> },
    { title: "Liability Shield", icon: Shield, headline: number(activity?.receipts), unit: "receipts · your account · all history", content: <>
      <Row label="Confirmed NFT mints" value={number(activity?.minted)} />
      <Row label="Pending on-chain" value={number(activity?.pending)} />
      <Row label="Latest biometric staging" value={health?.range?.max_processed_at ? relativeTime(health.range.max_processed_at) : "—"} />
    </> },
  ];
  return <section className="min-w-0 space-y-2" aria-label="Trading Desk overview">
    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
      <span role="status">{error ? "Some data unavailable" : busy ? "Refreshing…" : Number.isFinite(updated) ? `Updated ${new Date(updated).toLocaleTimeString()} · 30s refresh` : "Awaiting account data"}</span>
      <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="Refresh overview" disabled={busy} onClick={() => { void inventory.refetch(); void account.refetch(); }}><RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin motion-reduce:animate-none" : ""}`} /></Button>
    </div>
    {error && <p role="alert" className="text-xs text-destructive">{error.message}</p>}
    <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
      {panels.map(({ title, icon: Icon, headline, unit, content }) => <article key={title} className="min-w-0 rounded-md border border-border bg-card p-3 sm:p-4">
        <h2 className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Icon className="h-3.5 w-3.5 text-primary" />{title}</h2>
        <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">{headline}</div>
        <p className="mt-0.5 text-[10px] text-muted-foreground">{unit}</p>
        <dl className="mt-3 space-y-2 border-t border-border pt-3">{content}</dl>
      </article>)}
    </div>
  </section>;
}