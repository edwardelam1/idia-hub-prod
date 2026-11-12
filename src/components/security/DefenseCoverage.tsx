import { useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DEFENSE_PROFILES } from './defenseProfiles';
import { timeAgo } from './securityGlossary';

export interface Coverage { kind: string; last_observed_at: string | null; mode: string; }
export function useDefenseCoverage() {
  const [coverage, setCoverage] = useState<Coverage[]>([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const refresh = async () => {
    setLoading(true);
    console.log('[DefenseCoverage][PHASE_START]');
    try {
      const { data, error: err } = await supabase.functions.invoke('security-defense-status', { body: {} });
      if (err) throw err;
      setCoverage(Array.isArray(data?.coverage) ? data.coverage : []);
      setError(false);
    } catch (err) {
      console.error('[DefenseCoverage][ERROR]', err instanceof Error ? `${err.message}\n${err.stack}` : err);
      setError(true);
      setCoverage([]);
    } finally { setLoading(false); console.log('[DefenseCoverage][PHASE_END]'); }
  };
  useEffect(() => { refresh(); const timer = window.setInterval(refresh, 60_000); return () => window.clearInterval(timer); }, []);
  return { coverage, error, loading, refresh };
}
export const coverageLabel = (item?: Coverage) => !item?.last_observed_at ? 'No observations' : Date.now() - Date.parse(item.last_observed_at) > 75 * 60_000 ? 'Observation stale' : 'Observing';
export function DefenseCoverage({ state }: { state: ReturnType<typeof useDefenseCoverage> }) {
  return (
    <section className="border-y py-3">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
        <h2 className="min-w-0 flex-1 text-sm font-semibold">Threat-defense coverage</h2>
        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={state.refresh} disabled={state.loading} aria-label="Refresh defense coverage" title="Refresh defense coverage"><RefreshCw className="h-4 w-4" /></Button>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        <span>Signing queue: <span className="text-muted-foreground">Unverified</span></span>
        <span>Liquidity circuit breaker: <span className="text-muted-foreground">Unverified</span></span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Observation reports do not stop transactions or lock treasury funds.</p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {Object.entries(DEFENSE_PROFILES).filter(([, p]) => p.kind).map(([agent, p]) => {
          const item = state.coverage.find(c => c.kind === p.kind);
          return <div key={agent} className="flex min-w-0 items-center justify-between gap-2 text-xs">
            <span className="min-w-0 capitalize">{agent}</span>
            <div className="flex shrink-0 items-center gap-2"><Badge variant="outline" className="text-[10px]">{state.loading ? 'Checking' : state.error ? 'Unavailable' : coverageLabel(item)}</Badge>{item?.last_observed_at && <span className="text-muted-foreground">{timeAgo(item.last_observed_at)}</span>}</div>
          </div>;
        })}
      </div>
    </section>
  );
}