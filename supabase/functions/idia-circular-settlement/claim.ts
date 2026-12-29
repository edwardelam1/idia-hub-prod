// Payouts start only inside the Hub: synapse-controller inserts a settlement_queue row and
// the database trigger posts that row here. The request is only a pointer. Amount, buyer and
// contributors are always read back from the stored row, never from the request.
//
// The row id is random and readable only by the database and service functions, so it is what
// authorizes the call. No key is needed, and rotating the service key cannot stop payouts.
// To retry a row, set its status back to 'pending' and post it again the way the trigger does.

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function queueRowId(body: any): string | null {
  const id = body?.table === "settlement_queue" ? body?.record?.id : null;
  return typeof id === "string" && UUID_RE.test(id) ? id : null;
}

/** Atomically takes a pending row. Null means unknown, already taken or already settled. */
export async function claimQueuedPayout(db: any, id: string): Promise<Record<string, unknown> | null> {
  const { data, error } = await db
    .from("settlement_queue")
    .update({ status: "processing", last_attempt_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("reference_id, payload")
    .maybeSingle();
  if (error) throw new Error(`queue claim failed: ${error.message}`);
  if (!data) return null;
  return { ...(data.payload ?? {}), payment_reference: data.reference_id };
}
