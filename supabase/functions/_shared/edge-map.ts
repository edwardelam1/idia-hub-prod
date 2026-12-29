// ============================================================================
// _shared/edge-map.ts
// Mirror of src/lib/api.ts EDGE_MAP. Server-side single source of truth for
// which MCP tool names are allowed to relay into edge functions.
// Keep IN SYNC with src/lib/api.ts manually.
// ============================================================================

export const EDGE_MAP: Record<string, string> = {
  "/api/v1/synapse/controller": "synapse-controller",
  "/api/v1/settlement/circular": "idia-circular-settlement",
  "/api/v1/billing/withdraw/crypto": "withdraw-to-crypto",
  "/api/v1/best-friend/chat": "best-friend-ai",
  "/api/v1/vault/query": "execute-vault-query",
};

/**
 * Canonical MCP tool name -> edge function name + premium-gate flag.
 * Tool names match ENDPOINT_CONTRACTS in src/hooks/useMcpToolSchemas.ts.
 * Premium tools require a signed-challenge handshake (ed25519 or ed25519+ml-dsa-65).
 */
export interface ToolRoute {
  fn: string;
  premium: boolean;
  /** Local-only tools (e.g. Sovereign Vault) MUST execute on the user's
   * machine via idia-mcp-bridge. The cloud relay advertises them but
   * refuses to route them downstream. */
  local?: boolean;
}

export const TOOL_ROUTES: Record<string, ToolRoute> = {
  "synapse.controller.execute": { fn: "synapse-controller", premium: true },
  "settlement.circular.post": { fn: "idia-circular-settlement", premium: true },
  "billing.withdraw.crypto": { fn: "withdraw-to-crypto", premium: true },
  "best_friend.chat": { fn: "best-friend-ai", premium: false },
  // ---- Sovereign Vault — Supabase-backed under user's RLS ----
  "vault.note.read": { fn: "execute-vault-query", premium: false },
  "vault.search": { fn: "execute-vault-query", premium: false },
  "vault.note.append": { fn: "execute-vault-query", premium: false },
};

/** Back-compat flat map. Existing callers depend on this name. */
export const TOOL_TO_EDGE: Record<string, string> = Object.fromEntries(
  Object.entries(TOOL_ROUTES).map(([k, v]) => [k, v.fn]),
);