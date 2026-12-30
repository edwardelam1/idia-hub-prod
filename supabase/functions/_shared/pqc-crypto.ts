// ============================================================================
// pqc-crypto.ts — versioned hybrid (classical + post-quantum) primitives.
//
//   KEM        x25519+ml-kem-1024   combined through HKDF-SHA512
//   Signature  ed25519+ml-dsa-65    BOTH signatures must verify
//
// CUTOVER (docs/PQC_CUTOVER_NOTES.md):
//   - Production only ever holds the KEM PUBLIC key. hybridDecapsulate() is for the
//     offline M-of-N recovery station and tests; never call it from an edge function
//     and never put the secret key in an environment variable, Vault or table.
//   - @noble/post-quantum is self-audited, not independently audited, and makes no
//     constant-time claim. Keep signing and decapsulation out of browsers and off
//     shared hosts; replace with KMS/HSM/enclave operations at the AWS move.
//
// Logs carry step names and suite ids only — never keys, secrets or plaintext.
// ============================================================================
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { ml_kem1024 } from "@noble/post-quantum/ml-kem.js";

export const HYBRID_KEM_ALG = "x25519+ml-kem-1024";
export const LEGACY_SIGNATURE_ALG = "ed25519";
export const HYBRID_SIGNATURE_ALG = "ed25519+ml-dsa-65";
export type SignatureAlg = typeof LEGACY_SIGNATURE_ALG | typeof HYBRID_SIGNATURE_ALG;

const KEM_DOMAIN = "IDIA-HYBRID-KEM-V1";
const SIGNATURE_DOMAIN = "IDIA-HYBRID-SIG-V1";
const KEYGEN_DOMAIN = "IDIA-HYBRID-KEYGEN-V1";
const encoder = new TextEncoder();

/** Fields every stored or transmitted crypto object carries, so suites can rotate. */
export interface CryptoEnvelope<Alg extends string = string> {
  v: 1;
  alg: Alg;
  key_version: number;
}

export interface HybridKemKey {
  key_version: number;
  x25519: Uint8Array; // 32 bytes
  ml_kem_1024: Uint8Array; // public 1568 bytes, secret 3168 bytes
}

/** What is stored next to a wrapped data key. Contains no secret. */
export interface HybridKemEnvelope extends CryptoEnvelope<typeof HYBRID_KEM_ALG> {
  x25519_ephemeral: string; // base64, 32 bytes
  ml_kem_1024_ciphertext: string; // base64, 1568 bytes
}

export interface HybridPublicKeys {
  ed25519: Uint8Array; // 32 bytes
  ml_dsa_65: Uint8Array; // 1952 bytes
}
export type HybridSecretKeys = HybridPublicKeys; // 32-byte seed / 4032-byte secret key
export interface HybridSignature extends CryptoEnvelope<typeof HYBRID_SIGNATURE_ALG> {
  ed25519: Uint8Array; // 64 bytes
  ml_dsa_65: Uint8Array; // 3309 bytes
}

async function step<T>(name: string, run: () => Promise<T>): Promise<T> {
  console.log(`[BEGIN] PQC.${name}`);
  try {
    const result = await run();
    console.log(`[END] PQC.${name}`);
    return result;
  } catch (err) {
    console.error(`[ERROR] PQC.${name} ${err instanceof Error ? err.message : "unknown failure"}`);
    throw err;
  }
}

export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

/** Decodes base64 and requires the exact length the suite defines. */
export function fromBase64(value: unknown, length: number, label: string): Uint8Array<ArrayBuffer> {
  if (typeof value !== "string" || value.length > Math.ceil(length / 3) * 4) throw new Error(`Invalid ${label}`);
  let binary: string;
  try {
    binary = atob(value);
  } catch {
    throw new Error(`Invalid ${label}`);
  }
  if (binary.length !== length) throw new Error(`Invalid ${label}`);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function requireLength(bytes: Uint8Array, length: number, label: string) {
  if (!(bytes instanceof Uint8Array) || bytes.length !== length) throw new Error(`Invalid ${label}`);
}

function requireKeyVersion(version: number) {
  if (!Number.isSafeInteger(version) || version < 1) throw new Error("Invalid key_version");
}

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** Each field is prefixed with its 4-byte big-endian length, so fields cannot shift. */
function frame(...fields: (string | Uint8Array)[]): Uint8Array<ArrayBuffer> {
  return concat(fields.flatMap((field) => {
    const bytes = typeof field === "string" ? encoder.encode(field) : field;
    const size = new Uint8Array(4);
    new DataView(size.buffer).setUint32(0, bytes.length);
    return [size, bytes];
  }));
}

/** Web Crypto imports raw Ed25519/X25519 secrets only as PKCS#8; oid is 0x70 or 0x6e. */
function pkcs8(oid: number, secret: Uint8Array): Uint8Array<ArrayBuffer> {
  return concat([
    Uint8Array.from([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, oid, 0x04, 0x22, 0x04, 0x20]),
    secret,
  ]);
}

// ---- KEM -------------------------------------------------------------------

async function x25519Shared(secret: CryptoKey, peer: Uint8Array): Promise<Uint8Array> {
  const publicKey = await crypto.subtle.importKey("raw", new Uint8Array(peer), { name: "X25519" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "X25519", public: publicKey }, secret, 256));
  // An all-zero result means a low-order peer key contributed no secret.
  if (shared.every((b) => b === 0)) throw new Error("Invalid X25519 public key");
  return shared;
}

/**
 * Both shared secrets are HKDF input only and never used as a key directly. The
 * info field binds suite, key version, ciphertexts, recipient keys and context.
 */
async function combine(
  x25519Secret: Uint8Array,
  mlKemSecret: Uint8Array,
  ephemeral: Uint8Array,
  ciphertext: Uint8Array,
  recipient: HybridKemKey,
  context: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const ikm = concat([x25519Secret, mlKemSecret]);
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "HKDF",
    hash: "SHA-512",
    salt: encoder.encode(KEM_DOMAIN),
    info: frame(
      HYBRID_KEM_ALG, String(recipient.key_version), ephemeral, ciphertext,
      recipient.x25519, recipient.ml_kem_1024, context,
    ),
  }, key, 256);
  ikm.fill(0);
  x25519Secret.fill(0);
  mlKemSecret.fill(0);
  return new Uint8Array(bits);
}

/**
 * Derives a fresh AES-256 wrapping key for a recipient that is offline.
 * `context` must identify what is being wrapped (Phase 1: table + row id).
 */
export function hybridEncapsulate(
  recipient: HybridKemKey,
  context: string,
): Promise<{ envelope: HybridKemEnvelope; wrappingKey: Uint8Array<ArrayBuffer> }> {
  return step(`Encapsulate ${HYBRID_KEM_ALG}`, async () => {
    requireKeyVersion(recipient.key_version);
    requireLength(recipient.x25519, 32, "X25519 public key");
    requireLength(recipient.ml_kem_1024, 1568, "ML-KEM-1024 public key");
    const pair = await crypto.subtle.generateKey({ name: "X25519" }, false, ["deriveBits"]) as CryptoKeyPair;
    const ephemeral = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
    const classical = await x25519Shared(pair.privateKey, recipient.x25519);
    const { cipherText, sharedSecret } = ml_kem1024.encapsulate(recipient.ml_kem_1024);
    const wrappingKey = await combine(classical, sharedSecret, ephemeral, cipherText, recipient, context);
    return {
      wrappingKey,
      envelope: {
        v: 1,
        alg: HYBRID_KEM_ALG,
        key_version: recipient.key_version,
        x25519_ephemeral: toBase64(ephemeral),
        ml_kem_1024_ciphertext: toBase64(cipherText),
      },
    };
  });
}

/**
 * OFFLINE RECOVERY STATION AND TESTS ONLY (see file header).
 * ML-KEM rejects implicitly: a tampered ciphertext yields a different key rather than
 * an error, so the caller must rely on the AES-GCM tag to detect tampering.
 */
export function hybridDecapsulate(
  envelope: HybridKemEnvelope,
  recipient: HybridKemKey,
  secret: HybridKemKey,
  context: string,
): Promise<Uint8Array<ArrayBuffer>> {
  return step(`Decapsulate ${HYBRID_KEM_ALG}`, async () => {
    if (envelope?.v !== 1 || envelope.alg !== HYBRID_KEM_ALG) throw new Error("Unsupported envelope suite");
    if (envelope.key_version !== recipient.key_version || envelope.key_version !== secret.key_version) {
      throw new Error("Envelope key_version does not match the supplied key");
    }
    requireLength(secret.x25519, 32, "X25519 secret key");
    requireLength(secret.ml_kem_1024, 3168, "ML-KEM-1024 secret key");
    const ephemeral = fromBase64(envelope.x25519_ephemeral, 32, "X25519 ephemeral key");
    const ciphertext = fromBase64(envelope.ml_kem_1024_ciphertext, 1568, "ML-KEM-1024 ciphertext");
    const key = await crypto.subtle.importKey("pkcs8", pkcs8(0x6e, secret.x25519), { name: "X25519" }, false, ["deriveBits"]);
    const classical = await x25519Shared(key, ephemeral);
    const postQuantum = ml_kem1024.decapsulate(ciphertext, secret.ml_kem_1024);
    return combine(classical, postQuantum, ephemeral, ciphertext, recipient, context);
  });
}

// ---- Signatures ------------------------------------------------------------

/** Exact bytes both algorithms sign. Binding both public keys prevents mixing pairs. */
export function hybridSigningBytes(message: string, keyVersion: number, keys: HybridPublicKeys) {
  requireKeyVersion(keyVersion);
  return frame(SIGNATURE_DOMAIN, HYBRID_SIGNATURE_ALG, String(keyVersion), keys.ed25519, keys.ml_dsa_65, message);
}

export async function verifyEd25519(signature: Uint8Array, message: Uint8Array, publicKey: Uint8Array) {
  const key = await crypto.subtle.importKey("raw", new Uint8Array(publicKey), { name: "Ed25519" }, false, ["verify"]);
  return crypto.subtle.verify({ name: "Ed25519" }, key, new Uint8Array(signature), new Uint8Array(message));
}

/** Derives both signing key pairs from one high-entropy secret, separately per algorithm and version. */
export function deriveHybridSigningKeys(
  secret: string,
  keyVersion: number,
): Promise<{ publicKeys: HybridPublicKeys; secretKeys: HybridSecretKeys }> {
  return step(`DeriveSigningKeys v${keyVersion}`, async () => {
    requireKeyVersion(keyVersion);
    const ikm = await crypto.subtle.importKey("raw", encoder.encode(secret), "HKDF", false, ["deriveBits"]);
    const seedFor = async (alg: string) =>
      new Uint8Array(await crypto.subtle.deriveBits({
        name: "HKDF",
        hash: "SHA-512",
        salt: encoder.encode(KEYGEN_DOMAIN),
        info: frame(alg, String(keyVersion)),
      }, ikm, 256));
    const ed25519Seed = await seedFor("ed25519");
    const mlDsa = ml_dsa65.keygen(await seedFor("ml-dsa-65"));
    // Web Crypto returns the public half of a raw Ed25519 secret only through JWK.
    const key = await crypto.subtle.importKey("pkcs8", pkcs8(0x70, ed25519Seed), { name: "Ed25519" }, true, ["sign"]);
    const { x } = await crypto.subtle.exportKey("jwk", key);
    if (!x) throw new Error("Ed25519 public key unavailable");
    const ed25519Public = fromBase64(`${x.replace(/-/g, "+").replace(/_/g, "/")}=`, 32, "Ed25519 public key");
    return {
      publicKeys: { ed25519: ed25519Public, ml_dsa_65: mlDsa.publicKey },
      secretKeys: { ed25519: ed25519Seed, ml_dsa_65: mlDsa.secretKey },
    };
  });
}

/** Reference signer for server-side use and client implementers. Not for browsers. */
export function hybridSign(
  message: string,
  keyVersion: number,
  publicKeys: HybridPublicKeys,
  secretKeys: HybridSecretKeys,
): Promise<HybridSignature> {
  return step(`Sign ${HYBRID_SIGNATURE_ALG}`, async () => {
    const bytes = hybridSigningBytes(message, keyVersion, publicKeys);
    const key = await crypto.subtle.importKey("pkcs8", pkcs8(0x70, secretKeys.ed25519), { name: "Ed25519" }, false, ["sign"]);
    return {
      v: 1,
      alg: HYBRID_SIGNATURE_ALG,
      key_version: keyVersion,
      ed25519: new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, key, bytes)),
      ml_dsa_65: ml_dsa65.sign(bytes, secretKeys.ml_dsa_65, { context: encoder.encode(SIGNATURE_DOMAIN) }),
    };
  });
}

/** True only when BOTH signatures are valid over the same bytes. */
export function hybridVerify(message: string, signature: HybridSignature, publicKeys: HybridPublicKeys): Promise<boolean> {
  return step(`Verify ${HYBRID_SIGNATURE_ALG}`, async () => {
    if (signature.v !== 1 || signature.alg !== HYBRID_SIGNATURE_ALG) throw new Error("Unsupported signature suite");
    requireLength(publicKeys.ed25519, 32, "Ed25519 public key");
    requireLength(publicKeys.ml_dsa_65, 1952, "ML-DSA-65 public key");
    requireLength(signature.ed25519, 64, "Ed25519 signature");
    requireLength(signature.ml_dsa_65, 3309, "ML-DSA-65 signature");
    const bytes = hybridSigningBytes(message, signature.key_version, publicKeys);
    const classical = await verifyEd25519(signature.ed25519, bytes, publicKeys.ed25519);
    const postQuantum = ml_dsa65.verify(signature.ml_dsa_65, bytes, publicKeys.ml_dsa_65, {
      context: encoder.encode(SIGNATURE_DOMAIN),
    });
    return classical && postQuantum;
  });
}
