import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

// The example we publish must accept what the backend really signs, and refuse everything else.
mock.module("@/integrations/supabase/client", () => ({ supabase: {} }));

type Verify = (body: string, header: string, purpose: string, keys: unknown[], maxAge?: number) => boolean;
const body = '{"liability_receipt_id":"r1","status":"anchored_l2"}';
const globals = globalThis as Record<string, unknown>;
const originalDeno = globals.Deno;
let dir: string, verify: Verify, header: string, keys: unknown[];

beforeAll(async () => {
  globals.Deno = { env: { get: () => "test-seed-".repeat(8) } };
  const { PQ_VERIFY_EXAMPLE } = await import("../src/components/trading/ProtocolApiReference");
  const signing = await import("../supabase/functions/_shared/hybrid-signing");
  dir = mkdtempSync(join(process.cwd(), "node_modules", ".pq-example-"));
  const file = join(dir, "example.mjs");
  writeFileSync(file, PQ_VERIFY_EXAMPLE);
  verify = (await import(pathToFileURL(file).href)).verifyIdiaPostQuantum;
  header = (await signing.pqSignature("receipt", body, Math.floor(Date.now() / 1000) - 3600))!;
  keys = (await signing.publishedSigningKeys()).keys;
});
afterAll(() => {
  globals.Deno = originalDeno;
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe("published post-quantum verification example", () => {
  test("accepts a stored receipt", () => {
    expect(verify(body, header, "receipt", keys, Infinity)).toBe(true);
  });
  test("refuses a changed receipt, the wrong purpose, and an old webhook", () => {
    expect(verify(body.replace("r1", "r2"), header, "receipt", keys, Infinity)).toBe(false);
    expect(verify(body, header, "webhook", keys, Infinity)).toBe(false);
    expect(verify(body, header, "receipt", keys)).toBe(false);
  });
});
