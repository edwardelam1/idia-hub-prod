import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsFor, denied, resolveCaller, genericError } from '../_shared/edge-guard.ts';
import { SECURITY_KINDS } from '../_shared/security-threat-rules.ts';

Deno.serve(async req => {
  const headers = { ...corsFor(req), 'Content-Type': 'application/json' };
  if (req.method === 'OPTIONS') return new Response('ok', { headers });
  if (req.method !== 'POST') return new Response(JSON.stringify({ error: 'Method not allowed.' }), { status: 405, headers });
  console.log('[SecurityCoverage][PHASE_START]');
  try {
    const caller = await resolveCaller(req, 'SecurityCoverage', { allowPlainUsers: true });
    if (!caller) return denied(req, 401);
    const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', (Deno.env.get('IDIA_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) ?? '');
    const coverage = await Promise.all(SECURITY_KINDS.map(async kind => {
      console.log('[SecurityCoverage][QUERY][PHASE_START]', { kind });
      const { data, error } = await db.from('security_threat_observations').select('observed_at').eq('observation_kind', kind).order('observed_at', { ascending: false }).limit(1);
      if (error) throw error;
      console.log('[SecurityCoverage][QUERY][PHASE_END]', { kind });
      return { kind, last_observed_at: data?.[0]?.observed_at ?? null, mode: 'observation_only', enforcement_applied: false };
    }));
    console.log('[SecurityCoverage][PHASE_END]');
    return new Response(JSON.stringify({ coverage, signing_queue: 'unverified', liquidity_breaker: 'unverified' }), { headers });
  } catch (err) {
    console.error('[SecurityCoverage][ERROR]', err instanceof Error ? `${err.message}\n${err.stack}` : err);
    return genericError(req);
  }
});