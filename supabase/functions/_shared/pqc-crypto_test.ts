import { assert, assertEquals, assertNotEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { ml_kem1024 } from "@noble/post-quantum/ml-kem.js";
import {
  fromBase64, HYBRID_KEM_ALG, type HybridKemKey, hybridDecapsulate, hybridEncapsulate, type HybridPublicKeys,
  hybridSign, hybridVerify, toBase64,
} from "./pqc-crypto.ts";

const b64url = (v: string) => Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function curveKeys(name: "X25519" | "Ed25519", usages: KeyUsage[]) {
  const pair = await crypto.subtle.generateKey({ name }, true, usages) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { publicKey: b64url(jwk.x!), secretKey: b64url(jwk.d!) };
}
async function kemKeys(key_version = 1): Promise<{ pub: HybridKemKey; sec: HybridKemKey }> {
  const x = await curveKeys("X25519", ["deriveBits"]);
  const m = ml_kem1024.keygen();
  return {
    pub: { key_version, x25519: x.publicKey, ml_kem_1024: m.publicKey },
    sec: { key_version, x25519: x.secretKey, ml_kem_1024: m.secretKey },
  };
}
async function signingKeys(): Promise<{ pub: HybridPublicKeys; sec: HybridPublicKeys }> {
  const e = await curveKeys("Ed25519", ["sign", "verify"]);
  const m = ml_dsa65.keygen();
  return { pub: { ed25519: e.publicKey, ml_dsa_65: m.publicKey }, sec: { ed25519: e.secretKey, ml_dsa_65: m.secretKey } };
}
const flip = (b: Uint8Array) => { const c = new Uint8Array(b); c[0] ^= 1; return c; };

Deno.test("KEM round trip gives sender and recovery station the same key", async () => {
  const { pub, sec } = await kemKeys();
  const { envelope, wrappingKey } = await hybridEncapsulate(pub, "row-1");
  assertEquals([envelope.v, envelope.alg, envelope.key_version], [1, HYBRID_KEM_ALG, 1]);
  assertEquals(wrappingKey.length, 32);
  assertEquals(await hybridDecapsulate(envelope, pub, sec, "row-1"), wrappingKey);
});

Deno.test("KEM key changes when either half, or the context, is tampered with", async () => {
  const { pub, sec } = await kemKeys();
  const { envelope, wrappingKey } = await hybridEncapsulate(pub, "row-1");
  const pq = toBase64(flip(fromBase64(envelope.ml_kem_1024_ciphertext, 1568, "ct")));
  const classical = toBase64(flip(fromBase64(envelope.x25519_ephemeral, 32, "epk")));
  assertNotEquals(await hybridDecapsulate({ ...envelope, ml_kem_1024_ciphertext: pq }, pub, sec, "row-1"), wrappingKey);
  assertNotEquals(await hybridDecapsulate({ ...envelope, x25519_ephemeral: classical }, pub, sec, "row-1"), wrappingKey);
  assertNotEquals(await hybridDecapsulate(envelope, pub, sec, "row-2"), wrappingKey);
});

Deno.test("KEM needs both secret halves", async () => {
  const { pub, sec } = await kemKeys();
  const other = (await kemKeys()).sec;
  const { envelope, wrappingKey } = await hybridEncapsulate(pub, "row-1");
  assertNotEquals(await hybridDecapsulate(envelope, pub, { ...sec, x25519: other.x25519 }, "row-1"), wrappingKey);
  assertNotEquals(await hybridDecapsulate(envelope, pub, { ...sec, ml_kem_1024: other.ml_kem_1024 }, "row-1"), wrappingKey);
});

Deno.test("KEM refuses unknown suites, wrong key versions and low-order public keys", async () => {
  const { pub, sec } = await kemKeys();
  const { envelope } = await hybridEncapsulate(pub, "row-1");
  await assertRejects(() => hybridDecapsulate({ ...envelope, alg: "x25519" as typeof HYBRID_KEM_ALG }, pub, sec, "row-1"));
  await assertRejects(() => hybridDecapsulate({ ...envelope, key_version: 2 }, pub, sec, "row-1"));
  await assertRejects(() => hybridEncapsulate({ ...pub, x25519: new Uint8Array(32) }, "row-1"));
});

Deno.test("hybrid signature verifies only when both signatures are valid", async () => {
  const { pub, sec } = await signingKeys();
  const sig = await hybridSign("message", 1, pub, sec);
  assert(await hybridVerify("message", sig, pub));
  assertEquals(await hybridVerify("massage", sig, pub), false);
  assertEquals(await hybridVerify("message", { ...sig, ed25519: flip(sig.ed25519) }, pub), false);
  assertEquals(await hybridVerify("message", { ...sig, ml_dsa_65: flip(sig.ml_dsa_65) }, pub), false);
  assertEquals(await hybridVerify("message", { ...sig, key_version: 2 }, pub), false);
});
