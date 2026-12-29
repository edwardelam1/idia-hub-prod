import { assert, assertEquals, assertStringIncludes } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { HYBRID_SIGNATURE_ALG, hybridSign, LEGACY_SIGNATURE_ALG, toBase64 } from "./pqc-crypto.ts";
import {
  challengeMessage, generateStatelessChallenge, hashArgs, selectHandshakeAlg, verifySignatureChallenge,
} from "./mcp_edge_handshake_validator.ts";

const SECRET = "test-only-handshake-secret";
const ARGS = { a: 1 };
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const b64url = (v: string) => Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]) as CryptoKeyPair;
const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
const pq = ml_dsa65.keygen();
const pub = { ed25519: b64url(jwk.x!), ml_dsa_65: pq.publicKey };
const sec = { ed25519: b64url(jwk.d!), ml_dsa_65: pq.secretKey };
const verify = (credential: unknown, args: Record<string, unknown> = ARGS) =>
  verifySignatureChallenge(args, { "org.paymentauth/credential": credential }, SECRET);

async function legacy() {
  const challenge = await generateStatelessChallenge(await hashArgs(ARGS), SECRET);
  // Built by hand, exactly as clients that predate the hybrid suite do.
  const text = `${challenge.nonce}:${challenge.expiresAt}:${challenge.argsHash}`;
  const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", pair.privateKey, new TextEncoder().encode(text)));
  return { challenge, signature: toBase64(signature), publicKeyRaw: hex(pub.ed25519) };
}
async function hybrid() {
  const challenge = await generateStatelessChallenge(await hashArgs(ARGS), SECRET, HYBRID_SIGNATURE_ALG);
  const sig = await hybridSign(challengeMessage(challenge), 1, pub, sec);
  return {
    challenge, alg: HYBRID_SIGNATURE_ALG, key_version: 1, signature: toBase64(sig.ed25519), publicKeyRaw: hex(pub.ed25519),
    ml_dsa_65_signature: toBase64(sig.ml_dsa_65), ml_dsa_65_public_key: toBase64(pub.ml_dsa_65),
  };
}

Deno.test("negotiation: no offer stays legacy, hybrid wins when offered, unknown is refused", () => {
  assertEquals(selectHandshakeAlg(undefined), LEGACY_SIGNATURE_ALG);
  assertEquals(selectHandshakeAlg([LEGACY_SIGNATURE_ALG]), LEGACY_SIGNATURE_ALG);
  assertEquals(selectHandshakeAlg([LEGACY_SIGNATURE_ALG, HYBRID_SIGNATURE_ALG]), HYBRID_SIGNATURE_ALG);
  assertEquals(selectHandshakeAlg(["rsa"]), null);
  assertEquals(selectHandshakeAlg([]), null);
  assertEquals(selectHandshakeAlg(HYBRID_SIGNATURE_ALG), null);
});

Deno.test("existing Ed25519 clients keep working with an unchanged challenge", async () => {
  const c = await legacy();
  assertEquals(Object.keys(c.challenge).sort(), ["argsHash", "expiresAt", "nonce", "serverMac"]);
  assertEquals(await verify(c), { valid: true });
});

Deno.test("hybrid handshake verifies and rejects changed arguments or signatures", async () => {
  const c = await hybrid();
  assertEquals(await verify(c), { valid: true });
  assertEquals((await verify(c, { a: 2 })).valid, false);
  const bad = (await hybrid()).ml_dsa_65_signature;
  assertEquals((await verify({ ...c, ml_dsa_65_signature: bad })).valid, false);
  assertEquals((await verify({ ...c, signature: (await legacy()).signature })).valid, false);
});

Deno.test("a PQC-capable client is never verified on a legacy challenge", async () => {
  const c = await legacy();
  for (const hint of [{ supported_algs: [HYBRID_SIGNATURE_ALG] }, { ml_dsa_65_public_key: "x" }, { alg: HYBRID_SIGNATURE_ALG }]) {
    const verdict = await verify({ ...c, ...hint });
    assert(!verdict.valid);
    assertStringIncludes(verdict.error!, "Downgrade refused");
  }
});

Deno.test("a hybrid challenge cannot be answered with Ed25519 alone or stripped to legacy", async () => {
  const { challenge } = await hybrid();
  const sign = async (text: string) =>
    toBase64(new Uint8Array(await crypto.subtle.sign("Ed25519", pair.privateKey, new TextEncoder().encode(text))));
  const only = { publicKeyRaw: hex(pub.ed25519), signature: await sign(challengeMessage(challenge)) };
  assertEquals((await verify({ ...only, challenge })).valid, false);
  assertEquals((await verify({ ...only, challenge, alg: LEGACY_SIGNATURE_ALG })).valid, false);

  const { alg, ...stripped } = challenge;
  assertEquals((await verify({ ...only, challenge: stripped, signature: await sign(challengeMessage(stripped)) })).valid, false);
  // Same MAC input, with the suite label smuggled into the nonce.
  const smuggled = { ...stripped, nonce: `v2:${alg}:${challenge.nonce}` };
  assertEquals(challengeMessage(smuggled), challengeMessage(challenge));
  assertEquals((await verify({ ...only, challenge: smuggled })).valid, false);
});

Deno.test("malformed credentials are refused without throwing", async () => {
  for (const c of [{}, { challenge: null }, { ...(await hybrid()), key_version: undefined }, { ...(await legacy()), publicKeyRaw: "zz" }]) {
    assertEquals((await verify(c)).valid, false);
  }
});
