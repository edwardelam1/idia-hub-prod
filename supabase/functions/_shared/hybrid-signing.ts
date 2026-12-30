// ============================================================================
// hybrid-signing.ts — detached post-quantum signatures for webhooks and receipts.
//
//   X-IDIA-Signature-PQ:
//     t=<unix>,kv=<key version>,alg=ed25519+ml-dsa-65,ed25519=<base64>,ml-dsa-65=<base64>
//
// The signed message is `<purpose>.<t>.<raw body>`; purpose is "webhook" or "receipt",
// so a signature made for one can never be presented as the other.
//
// CUTOVER (docs/PQC_CUTOVER_NOTES.md, Phase 3): the seed in IDIA_SIGNING_SEED_V<n> can
// forge signatures but decrypts nothing. At the AWS move, replace it with KMS signing
// keys published under a new key version, and keep publishing the old public keys.
// ============================================================================
import {
  deriveHybridSigningKeys, fromBase64, HYBRID_SIGNATURE_ALG, hybridSign, hybridVerify, toBase64,
  type HybridPublicKeys, type HybridSecretKeys,
} from "./pqc-crypto.ts";

export const PQ_SIGNATURE_HEADER = "X-IDIA-Signature-PQ";
export type SignedPurpose = "webhook" | "receipt";

/** Oldest first; the last one signs. Append a version to rotate, never reuse a number. */
const KEY_VERSIONS = [1];
const MAX_AGE_SECONDS = 300;

interface SigningKey { version: number; publicKeys: HybridPublicKeys; secretKeys: HybridSecretKeys }
const loaded = new Map<number, Promise<SigningKey>>();

function signingKey(version: number): Promise<SigningKey> {
  const cached = loaded.get(version);
  if (cached) return cached;
  const pending = (async () => {
    const seed = Deno.env.get(`IDIA_SIGNING_SEED_V${version}`) ?? "";
    if (seed.length < 32) throw new Error(`Signing key version ${version} is not configured`);
    return { version, ...await deriveHybridSigningKeys(seed, version) };
  })();
  loaded.set(version, pending);
  pending.catch(() => loaded.delete(version));
  return pending;
}

const signedMessage = (purpose: SignedPurpose, unix: number, rawBody: string) => `${purpose}.${unix}.${rawBody}`;

/**
 * Returns the header value, or null when signing is unavailable. Callers then send no
 * post-quantum header: by this point a delivery or a charge has already happened, and a
 * verifier that requires the header rejects its absence, so this is not a silent downgrade.
 */
export async function pqSignature(purpose: SignedPurpose, rawBody: string, unix: number): Promise<string | null> {
  try {
    const key = await signingKey(KEY_VERSIONS[KEY_VERSIONS.length - 1]);
    const sig = await hybridSign(signedMessage(purpose, unix, rawBody), key.version, key.publicKeys, key.secretKeys);
    return `t=${unix},kv=${key.version},alg=${sig.alg},ed25519=${toBase64(sig.ed25519)},ml-dsa-65=${toBase64(sig.ml_dsa_65)}`;
  } catch (err) {
    console.error(`[ERROR] HybridSigning.${purpose} ${err instanceof Error ? err.message : "unknown failure"}`);
    return null;
  }
}

/** Adds the signature to a successful receipt response, over the exact bytes the caller receives. */
export async function signReceiptResponse(res: Response): Promise<Response> {
  if (!res.ok) return res;
  const raw = await res.text();
  const headers = new Headers(res.headers);
  const signature = await pqSignature("receipt", raw, Math.floor(Date.now() / 1000));
  if (signature) {
    headers.set(PQ_SIGNATURE_HEADER, signature);
    const exposed = headers.get("Access-Control-Expose-Headers");
    headers.set("Access-Control-Expose-Headers", exposed ? `${exposed}, ${PQ_SIGNATURE_HEADER}` : PQ_SIGNATURE_HEADER);
  }
  return new Response(raw, { status: res.status, headers });
}

/** Public half only. Anyone may read this to verify webhooks and receipts. */
export async function publishedSigningKeys() {
  const keys = await Promise.all(KEY_VERSIONS.map(signingKey));
  return {
    header: PQ_SIGNATURE_HEADER,
    alg: HYBRID_SIGNATURE_ALG,
    current_key_version: KEY_VERSIONS[KEY_VERSIONS.length - 1],
    keys: keys.map((k) => ({
      key_version: k.version,
      ed25519: toBase64(k.publicKeys.ed25519),
      ml_dsa_65: toBase64(k.publicKeys.ml_dsa_65),
    })),
  };
}

/**
 * Reference verifier. Pass `maxAgeSeconds: null` for a stored receipt, whose signature
 * stays valid; webhooks keep the 5-minute replay window.
 */
export async function verifyPqSignature(
  header: string,
  purpose: SignedPurpose,
  rawBody: string,
  keys: ReadonlyMap<number, HybridPublicKeys>,
  opts: { nowUnix?: number; maxAgeSeconds?: number | null } = {},
): Promise<boolean> {
  const fields = new Map(header.split(",").map((part) => {
    const at = part.indexOf("="); // base64 values may end in "="
    return [part.slice(0, at), part.slice(at + 1)] as const;
  }));
  const unix = Number(fields.get("t"));
  const version = Number(fields.get("kv"));
  const publicKeys = keys.get(version);
  if (fields.get("alg") !== HYBRID_SIGNATURE_ALG || !Number.isSafeInteger(unix) || !publicKeys) return false;
  const maxAge = opts.maxAgeSeconds === undefined ? MAX_AGE_SECONDS : opts.maxAgeSeconds;
  if (maxAge !== null && Math.abs((opts.nowUnix ?? Date.now() / 1000) - unix) > maxAge) return false;
  try {
    return await hybridVerify(signedMessage(purpose, unix, rawBody), {
      v: 1,
      alg: HYBRID_SIGNATURE_ALG,
      key_version: version,
      ed25519: fromBase64(fields.get("ed25519"), 64, "Ed25519 signature"),
      ml_dsa_65: fromBase64(fields.get("ml-dsa-65"), 3309, "ML-DSA-65 signature"),
    }, publicKeys);
  } catch {
    return false;
  }
}
