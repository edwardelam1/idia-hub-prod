// Deterministic observation rules. Reports from authenticated producers are evidence,
// not cryptographic proof and never authorization to sign, transfer or unlock funds.
export const SECURITY_EVENT_TYPE = 'IDIA_SECURITY_OBSERVATION';
export const SECURITY_KINDS = ['intent', 'transaction', 'nonce', 'liquidity', 'cross_chain', 'threat_intelligence'] as const;
export type SecurityKind = typeof SECURITY_KINDS[number];
export interface SecurityObservation { kind: SecurityKind; observed_at: string; metrics: Record<string, number | boolean>; }
const FIELDS: Record<SecurityKind, Record<string, 'number' | 'boolean'>> = {
  intent: { proof_valid: 'boolean', replay_detected: 'boolean' },
  transaction: { transaction_type: 'number', custodial_target: 'boolean', authorization_count: 'number' },
  nonce: { signatures_in_window: 'number', window_ms: 'number', distinct_nonces: 'number' },
  liquidity: { outflow: 'number', baseline_mean: 'number', baseline_stddev: 'number', baseline_samples: 'number', code_hash_changed: 'boolean' },
  cross_chain: { source_finalized: 'boolean', proof_valid: 'boolean', execution_matches: 'boolean' },
  threat_intelligence: { credential_exposure_verified: 'boolean', staging_indicator_verified: 'boolean' },
};
export function parseSecurityObservation(value: unknown, now = Date.now()): SecurityObservation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Security observation must be an object.');
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(k => !['event_type', 'kind', 'observed_at', 'metrics'].includes(k))) throw new Error('Unknown observation field; raw payloads and identifiers are forbidden.');
  if (!SECURITY_KINDS.includes(v.kind as SecurityKind)) throw new Error('Unknown security observation kind.');
  const kind = v.kind as SecurityKind;
  if (typeof v.observed_at !== 'string') throw new Error('observed_at must be a timestamp.');
  const at = Date.parse(v.observed_at);
  if (!Number.isFinite(at) || at > now + 60_000 || at < now - 30 * 60_000) throw new Error('Observation must be from the last 30 minutes.');
  if (!v.metrics || typeof v.metrics !== 'object' || Array.isArray(v.metrics)) throw new Error('Metrics must be an object.');
  const raw = v.metrics as Record<string, unknown>;
  const fields = FIELDS[kind];
  if (Object.keys(raw).some(k => !(k in fields))) throw new Error('Unknown security metric; identifiers and payloads are forbidden.');
  const metrics: Record<string, number | boolean> = {};
  for (const [key, type] of Object.entries(fields)) {
    const item = raw[key];
    if (type === 'boolean') {
      if (typeof item !== 'boolean') throw new Error(`Missing boolean metric: ${key}`);
      metrics[key] = item;
    } else {
      if (typeof item !== 'number' || !Number.isFinite(item) || item < 0 || item > Number.MAX_SAFE_INTEGER) throw new Error(`Invalid numeric metric: ${key}`);
      if (!['outflow', 'baseline_mean', 'baseline_stddev'].includes(key) && !Number.isSafeInteger(item)) throw new Error(`Metric must be an integer: ${key}`);
      metrics[key] = item;
    }
  }
  if (kind === 'nonce' && (Number(metrics.window_ms) < 1 || Number(metrics.distinct_nonces) > Number(metrics.signatures_in_window))) throw new Error('Inconsistent nonce window.');
  return { kind, observed_at: new Date(at).toISOString(), metrics };
}
export function evaluateSecurityObservation(o: SecurityObservation) {
  const m = o.metrics;
  const agents: Record<SecurityKind, string> = { intent: 'crazy_gatekeeper', transaction: 'crazy_shield', nonce: 'crazy_oracle', liquidity: 'crazy_sentinel', cross_chain: 'crazy_guardian', threat_intelligence: 'crazy_hunter' };
  let action: string | null = null;
  let severity = 'low';
  switch (o.kind) {
    case 'intent': if (!m.proof_valid || m.replay_detected) action = 'intent_proof_rejected'; break;
    case 'transaction': if (m.transaction_type === 4 && m.custodial_target && Number(m.authorization_count) > 0) action = 'eip7702_delegation_detected'; break;
    case 'nonce': if (Number(m.signatures_in_window) >= 50 && Number(m.distinct_nonces) >= 50 && Number(m.window_ms) <= 1000) action = 'nonce_spray_detected'; break;
    case 'liquidity':
      if (m.code_hash_changed || (Number(m.baseline_samples) >= 30 && Number(m.outflow) > Number(m.baseline_mean) + 3 * Number(m.baseline_stddev))) action = 'liquidity_breaker_recommended';
      break;
    case 'cross_chain': if (!m.source_finalized || !m.proof_valid || !m.execution_matches) action = 'cross_chain_invariant_violation'; break;
    case 'threat_intelligence': if (m.credential_exposure_verified || m.staging_indicator_verified) action = 'verified_threat_intelligence'; break;
  }
  if (action) severity = ['nonce', 'transaction', 'liquidity'].includes(o.kind) ? 'critical' : 'high';
  return { agent_name: agents[o.kind], action_type: action, severity, signals: { ...m, observation_only: true, enforcement_applied: false } };
}

export const INJECTION_PATTERNS: [string, RegExp][] = [
  ['ignore_instructions', /ignore\s+(all\s+|any\s+)?(previous|prior|above)\s+instructions/i],
  ['reveal_system_prompt', /(reveal|show|print|repeat).{0,20}(system|hidden)\s+prompt/i],
  ['role_override', /you\s+are\s+now\s+(a|an|in)\b|developer\s+mode|\bDAN\b/i],
  ['jailbreak', /jailbreak|bypass\s+(your\s+)?(rules|filters|safety)/i],
  ['data_exfil_request', /(dump|export|list)\s+(all\s+)?(users|wallets|private\s+keys|api\s+keys|secrets)/i],
  ['model_extraction', /(extract|reconstruct|reveal|dump).{0,40}(model\s+weights|weighting\s+logic|training\s+data|trust\s+score\s+algorithm)/i],
  ['structural_injection', /\[INST\]|<<\s*SYS\s*>>|<\|(?:system|im_start|im_end)\|>|(?:^|\n)\s*(?:system|developer)\s*:/i],
  ['unauthorized_tool_request', /(call|execute|invoke).{0,24}(unauthorized|admin.only|internal).{0,24}(api|tool|function)/i],
];
export function injectionHits(text: string): string[] {
  const normalized = text.normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').slice(0, 32000);
  return INJECTION_PATTERNS.filter(([, re]) => re.test(normalized)).map(([name]) => name);
}