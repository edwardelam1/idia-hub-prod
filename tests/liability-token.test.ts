import { describe, expect, test } from "bun:test";
import { intakeLiabilityHash, liabilityHash, liabilityHeaders, liabilityToken, receiptToken } from "../supabase/functions/_shared/liability-token";

describe("receipt token contract", () => {
  test("header is LT-prefixed exactly once and readable alongside existing headers", () => {
    const headers = liabilityHeaders({ "Access-Control-Expose-Headers": "X-RateLimit-Limit, Idempotent-Replayed", "Access-Control-Allow-Origin": "https://hub.thebigidia.com" }, { liability_token_hash: "abc123" });
    expect(headers.get("X-IDIA-LIABILITY-TOKEN")).toBe("LT-abc123");
    expect(headers.get("Access-Control-Expose-Headers")).toBe("X-RateLimit-Limit, Idempotent-Replayed, X-IDIA-LIABILITY-TOKEN");
    expect(headers.get("Access-Control-Allow-Origin")).toBe("https://hub.thebigidia.com");
    expect(liabilityToken("LT-abc123")).toBe("LT-abc123");
  });
  test("AI never mistakes the DigiRAMP anchor for a Liability Token", () => {
    expect(receiptToken({ digiramp_anchor_id: "0xanchor", liability_token_hash: "receipt123" })).toBe("LT-receipt123");
    expect(receiptToken({ digiramp_anchor_id: "0xanchor" })).toBeNull();
  });
  test("relay preserves the downstream token rather than issuing a second token", () => {
    const upstream = new Headers({ "X-IDIA-LIABILITY-TOKEN": "LT-authoritative" });
    expect(liabilityHeaders({}, { liability_token_hash: "different" }, upstream).get("X-IDIA-LIABILITY-TOKEN")).toBe("LT-authoritative");
  });
  test("utility settlement exposes the nested controller receipt unchanged", () => {
    expect(liabilityHeaders({}, { status: "settled", receipt: { liability_token_hash: "controller123" } }).get("X-IDIA-LIABILITY-TOKEN")).toBe("LT-controller123");
  });
  test("missing receipts, sandbox and denied operations issue no token", () => {
    for (const body of [null, { error: "unauthorized" }, { sandbox_mode: true }, { liability_token_hash: null }]) {
      expect(liabilityHeaders({}, body).has("X-IDIA-LIABILITY-TOKEN")).toBe(false);
    }
    expect(liabilityToken("abc\r\nInjected: true")).toBeNull();
  });
  test("generation retains SHA256 client|timestamp|checksum", async () => {
    const { createHash } = await import("node:crypto");
    expect(await liabilityHash("buyer", "2026-11-23T20:51:00.000Z", "checksum")).toBe(createHash("sha256").update("buyer|2026-11-23T20:51:00.000Z|checksum").digest("hex"));
  });
  test("Vulture ingest and verification bind the same immutable receipt", async () => {
    const row = { id: "receipt-1", tenant_id: "owner", created_at: "2026-11-23T20:51:00+00:00", sanitized_hash: "checksum" };
    const ingest = await intakeLiabilityHash(row);
    expect(await intakeLiabilityHash({ ...row, created_at: "2026-11-23T20:51:00.000Z" })).toBe(ingest);
    expect(await intakeLiabilityHash({ ...row, tenant_id: "other-owner" })).not.toBe(ingest);
    expect(await intakeLiabilityHash({ ...row, id: "receipt-2" })).not.toBe(ingest);
  });
  test("idempotent utility replay retains the stored token and replay header", () => {
    const stored = JSON.parse(JSON.stringify({ liability_token_hash: "stored123", results: [] }));
    const response = new Response(JSON.stringify(stored), { headers: liabilityHeaders({ "Idempotent-Replayed": "true" }, stored) });
    expect(response.headers.get("X-IDIA-LIABILITY-TOKEN")).toBe("LT-stored123");
    expect(response.headers.get("Idempotent-Replayed")).toBe("true");
  });
});