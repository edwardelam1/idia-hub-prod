import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { claimQueuedPayout, queueRowId } from "./claim.ts";

const ID = "3f0c2a1e-5b7d-4c8a-9e21-0a1b2c3d4e5f";

/** Applies the update's filters to in-memory rows the way the database does. */
function fakeDb(rows: any[]) {
  return {
    from: () => {
      let patch: any;
      const filters: [string, unknown][] = [];
      const q: any = {
        update: (p: any) => (patch = p, q),
        eq: (k: string, v: unknown) => (filters.push([k, v]), q),
        select: () => q,
        maybeSingle: () => {
          const row = rows.find((r) => filters.every(([k, v]) => r[k] === v));
          if (row) Object.assign(row, patch);
          return Promise.resolve({ data: row ?? null, error: null });
        },
      };
      return q;
    },
  };
}
const row = (status: string) => ({ id: ID, status, reference_id: "SYN-1", payload: { total_fiat_amount: 0.75, buyer_id: "b" } });

Deno.test("a request that is not a queue row is refused, whatever amount it names", () => {
  const made = { total_fiat_amount: 10000, buyer_id: "x", contributing_users: [{ user_id: "x" }] };
  assertEquals(queueRowId(made), null);
  assertEquals(queueRowId({ record: { payload: made } }), null);
  assertEquals(queueRowId({ table: "settlement_queue", record: { id: "SYN-1", payload: made } }), null);
  assertEquals(queueRowId(null), null);
});

Deno.test("the recorded amount is paid even when the request names another", async () => {
  const id = queueRowId({ table: "settlement_queue", record: { id: ID, payload: { total_fiat_amount: 10000 } } });
  const payout = await claimQueuedPayout(fakeDb([row("pending")]), id!);
  assertEquals(payout, { total_fiat_amount: 0.75, buyer_id: "b", payment_reference: "SYN-1" });
});

Deno.test("a payout can be taken once, and never after it has been processed", async () => {
  const db = fakeDb([row("pending")]);
  assertEquals((await claimQueuedPayout(db, ID))?.payment_reference, "SYN-1");
  assertEquals(await claimQueuedPayout(db, ID), null);
  for (const status of ["completed", "partial", "failed"]) {
    assertEquals(await claimQueuedPayout(fakeDb([row(status)]), ID), null);
  }
});
