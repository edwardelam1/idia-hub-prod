import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { PQ_SIGNATURE_HEADER, pqSignature, publishedSigningKeys, signReceiptResponse, verifyPqSignature } from "./hybrid-signing.ts";
import { sendSigned } from "./protocol-webhooks.ts";
import { fromBase64 } from "./pqc-crypto.ts";

const NOW = 1_800_000_000;
const BODY = '{"id":"evt","type":"webhook.test"}';

async function publicKeys() {
  const { keys } = await publishedSigningKeys();
  return new Map(keys.map((k) => [k.key_version, {
    ed25519: fromBase64(k.ed25519, 32, "key"),
    ml_dsa_65: fromBase64(k.ml_dsa_65, 1952, "key"),
  }]));
}

// Runs first: later tests configure the key.
Deno.test("without a signing key nothing claims to be post-quantum signed", async () => {
  Deno.env.delete("IDIA_SIGNING_SEED_V1");
  assertEquals(await pqSignature("webhook", BODY, NOW), null);
  const receipt = await signReceiptResponse(new Response(BODY));
  assertEquals(receipt.headers.get(PQ_SIGNATURE_HEADER), null);
  assertEquals(await receipt.text(), BODY);
  Deno.env.set("IDIA_SIGNING_SEED_V1", "test-seed-".repeat(8));
});

Deno.test("a webhook signature verifies with only the published keys", async () => {
  const header = (await pqSignature("webhook", BODY, NOW))!;
  assert(await verifyPqSignature(header, "webhook", BODY, await publicKeys(), { nowUnix: NOW + 60 }));
  assert(header.length < 8000, "must fit common 8 KB header limits");
});

Deno.test("changed body, time, purpose or either signature half is refused", async () => {
  const keys = await publicKeys();
  const header = (await pqSignature("webhook", BODY, NOW))!;
  const other = (await pqSignature("webhook", `${BODY} `, NOW))!;
  const field = (h: string, name: string) => h.split(",").find((p) => p.startsWith(`${name}=`))!;
  const at = { nowUnix: NOW };
  assertEquals(await verifyPqSignature(header, "webhook", `${BODY} `, keys, at), false);
  assertEquals(await verifyPqSignature(header, "receipt", BODY, keys, at), false);
  assertEquals(await verifyPqSignature(header.replace(`t=${NOW}`, `t=${NOW + 1}`), "webhook", BODY, keys, at), false);
  for (const name of ["ed25519", "ml-dsa-65"]) {
    const mixed = header.replace(field(header, name), field(other, name));
    assertEquals(await verifyPqSignature(mixed, "webhook", BODY, keys, at), false, name);
    assertEquals(await verifyPqSignature(header.replace(`,${field(header, name)}`, ""), "webhook", BODY, keys, at), false, name);
  }
});

Deno.test("an old webhook is refused but a stored receipt stays verifiable", async () => {
  const keys = await publicKeys();
  const later = NOW + 86_400;
  const webhook = (await pqSignature("webhook", BODY, NOW))!;
  const receipt = (await pqSignature("receipt", BODY, NOW))!;
  assertEquals(await verifyPqSignature(webhook, "webhook", BODY, keys, { nowUnix: later }), false);
  assert(await verifyPqSignature(receipt, "receipt", BODY, keys, { nowUnix: later, maxAgeSeconds: null }));
});

Deno.test("receipts are signed over the bytes received, errors are not signed", async () => {
  const signed = await signReceiptResponse(new Response(BODY, { status: 202, headers: { "Access-Control-Expose-Headers": "X-A" } }));
  assertEquals(signed.status, 202);
  assertEquals(signed.headers.get("Access-Control-Expose-Headers"), `X-A, ${PQ_SIGNATURE_HEADER}`);
  assert(await verifyPqSignature(signed.headers.get(PQ_SIGNATURE_HEADER)!, "receipt", await signed.text(), await publicKeys()));
  const failed = await signReceiptResponse(new Response("{}", { status: 404 }));
  assertEquals(failed.headers.get(PQ_SIGNATURE_HEADER), null);
  await failed.body?.cancel();
});

Deno.test("a delivered webhook carries both signatures over the body on the wire", async () => {
  let seen: { headers: Headers; body: string } | undefined;
  const server = Deno.serve({ port: 0, onListen: () => {} }, async (req) => {
    seen = { headers: req.headers, body: await req.text() };
    return new Response("ok");
  });
  try {
    assertEquals(await sendSigned(`http://127.0.0.1:${server.addr.port}/`, "whsec_test", { type: "webhook.test" }, "Test"), 200);
  } finally {
    await server.shutdown();
  }
  const pq = seen!.headers.get(PQ_SIGNATURE_HEADER)!;
  assertEquals(seen!.headers.get("X-IDIA-Signature")!.split(",")[0], pq.split(",")[0]);
  assert(await verifyPqSignature(pq, "webhook", seen!.body, await publicKeys()));
});
