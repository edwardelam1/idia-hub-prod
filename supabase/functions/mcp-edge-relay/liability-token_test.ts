import { assertEquals, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { liabilityHeaders, intakeLiabilityHash, receiptToken } from "../_shared/liability-token.ts";

Deno.test("Liability Token survives HTTP JSON-RPC wrapping and CORS exposure", async () => {
  const downstream = new Response(JSON.stringify({ liability_token_hash: "receipt123" }), {
    headers: liabilityHeaders({ "Content-Type": "application/json" }, { liability_token_hash: "receipt123" }),
  });
  const data = await downstream.json();
  const relay = new Response(JSON.stringify({ jsonrpc: "2.0", result: { content: [{ type: "text", text: JSON.stringify(data) }] } }), {
    headers: liabilityHeaders({ "Access-Control-Expose-Headers": "X-RateLimit-Limit" }, data, downstream.headers),
  });
  assertEquals(relay.headers.get("X-IDIA-LIABILITY-TOKEN"), "LT-receipt123");
  assertEquals(relay.headers.get("Access-Control-Expose-Headers"), "X-RateLimit-Limit, X-IDIA-LIABILITY-TOKEN");
});

Deno.test("Vulture immutable receipt token is stable and tenant-bound", async () => {
  const row = { id: "receipt", tenant_id: "owner", created_at: "2026-11-23T20:51:00Z", sanitized_hash: "digest" };
  assertEquals(await intakeLiabilityHash(row), await intakeLiabilityHash({ ...row, created_at: "2026-11-23T20:51:00.000+00:00" }));
  assertNotEquals(await intakeLiabilityHash(row), await intakeLiabilityHash({ ...row, tenant_id: "other" }));
});

Deno.test("no token minted for an anchor-only response or sandbox", () => {
  assertEquals(receiptToken({ digiramp_anchor_id: "0xanchor" }), null);
  assertEquals(liabilityHeaders({}, { sandbox_mode: true }).get("X-IDIA-LIABILITY-TOKEN"), null);
});