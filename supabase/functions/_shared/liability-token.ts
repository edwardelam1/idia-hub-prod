// Receipt tokens attest to a committed operation, not an NFT mint or an export license.
export const LIABILITY_HEADER = "X-IDIA-LIABILITY-TOKEN";

export function liabilityToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim().replace(/^LT-/i, "");
  return /^[A-Za-z0-9_-]{1,256}$/.test(raw) ? `LT-${raw}` : null;
}

export function receiptToken(receipt: unknown): string | null {
  if (!receipt || typeof receipt !== "object") return null;
  const r = receipt as Record<string, unknown>;
  const nested = r.receipt && typeof r.receipt === "object" ? r.receipt as Record<string, unknown> : null;
  return liabilityToken(r.liability_token_hash) ?? liabilityToken(r.liability_token)
    ?? liabilityToken(nested?.liability_token_hash) ?? liabilityToken(nested?.liability_token);
}

export function liabilityHeaders(base: HeadersInit, receipt?: unknown, upstream?: Headers): Headers {
  const headers = new Headers(base);
  const exposed = new Map<string, string>();
  for (const name of (headers.get("Access-Control-Expose-Headers") ?? "").split(",")) {
    if (name.trim()) exposed.set(name.trim().toLowerCase(), name.trim());
  }
  exposed.set(LIABILITY_HEADER.toLowerCase(), LIABILITY_HEADER);
  headers.set("Access-Control-Expose-Headers", [...exposed.values()].join(", "));
  const token = liabilityToken(upstream?.get(LIABILITY_HEADER)) ?? receiptToken(receipt);
  if (token) headers.set(LIABILITY_HEADER, token);
  return headers;
}

export async function liabilityHash(clientId: string, timestamp: string, checksum: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${clientId}|${timestamp}|${checksum}`));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// The immutable intake receipt supplies all inputs; verify returns the identical token.
export function intakeLiabilityHash(row: { id: string; tenant_id: string; created_at: string; sanitized_hash: string }): Promise<string> {
  return liabilityHash(row.tenant_id, new Date(row.created_at).toISOString(), `${row.id}|${row.sanitized_hash}`);
}