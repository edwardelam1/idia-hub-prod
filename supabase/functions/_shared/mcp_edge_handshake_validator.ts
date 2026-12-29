// ============================================================================
// mcp_edge_handshake_validator.ts
// Stateless HMAC-anchored handshake validator. Suites: legacy ed25519 and
// hybrid ed25519+ml-dsa-65 (see docs/PQC_CUTOVER_NOTES.md). Eliminates the
// isolate-memory replay-state pattern: every challenge envelope carries its
// own server-issued MAC, so any isolate can verify any client signature
// without cross-isolate coordination.
//
// Downgrade rule: the suite is negotiated in tools/challenge and, for hybrid,
// covered by the server MAC. A credential that shows any post-quantum support
// is refused on a legacy challenge instead of falling back to Ed25519.
//
// CUTOVER: public keys arrive with the request and are not yet matched to a
// registered key, so a signature proves possession of *a* key, not whose it is.
// ============================================================================
import {
  fromBase64,
  HYBRID_SIGNATURE_ALG,
  hybridVerify,
  LEGACY_SIGNATURE_ALG,
  type SignatureAlg,
  verifyEd25519,
} from "./pqc-crypto.ts";

export interface ChallengeEnvelope {
  nonce: string;
  expiresAt: number;
  argsHash: string;
  serverMac: string; // Cryptographic integrity proof of server generation
  alg?: typeof HYBRID_SIGNATURE_ALG; // Absent on legacy challenges (wire format unchanged)
}

export interface CredentialMeta {
  signature: string; // Base64 Ed25519 signature
  challenge: ChallengeEnvelope;
  publicKeyRaw: string; // Hex-encoded raw Ed25519 public key
  // Hybrid clients also send:
  alg?: string;
  key_version?: number;
  supported_algs?: string[];
  ml_dsa_65_signature?: string; // Base64, 3309 bytes
  ml_dsa_65_public_key?: string; // Base64, 1952 bytes
}

/** Advertised by mcp-manifest and by initialize. Strongest suite first. */
export const HANDSHAKE_CAPABILITIES = {
  version: 1,
  supported_algs: [HYBRID_SIGNATURE_ALG, LEGACY_SIGNATURE_ALG],
  default_alg: LEGACY_SIGNATURE_ALG,
  negotiation: "Send params.supported_algs to tools/challenge. Hybrid is selected when listed and cannot fall back.",
};

/**
 * Picks the suite for a challenge. Clients that send nothing predate negotiation
 * and keep Ed25519. Returns null when nothing offered is supported.
 */
export function selectHandshakeAlg(offered: unknown): SignatureAlg | null {
  if (offered === undefined) return LEGACY_SIGNATURE_ALG;
  if (!Array.isArray(offered)) return null;
  if (offered.includes(HYBRID_SIGNATURE_ALG)) return HYBRID_SIGNATURE_ALG;
  return offered.includes(LEGACY_SIGNATURE_ALG) ? LEGACY_SIGNATURE_ALG : null;
}

/** The text the server MACs and the client signs. The legacy form must not change. */
export function challengeMessage(c: Pick<ChallengeEnvelope, "nonce" | "expiresAt" | "argsHash" | "alg">): string {
  const base = `${c.nonce}:${c.expiresAt}:${c.argsHash}`;
  return c.alg ? `v2:${c.alg}:${base}` : base;
}

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const HASH_RE = /^[0-9a-f]{64}$/;

/** Strict field shapes also stop a hybrid message being re-read as a legacy nonce. */
function isChallenge(c: any): c is ChallengeEnvelope {
  return !!c && typeof c === "object" && UUID_RE.test(c.nonce) && Number.isSafeInteger(c.expiresAt) &&
    HASH_RE.test(c.argsHash) && HASH_RE.test(c.serverMac) &&
    (c.alg === undefined || c.alg === HYBRID_SIGNATURE_ALG);
}

function showsPqcSupport(c: CredentialMeta): boolean {
  return c.alg === HYBRID_SIGNATURE_ALG || c.ml_dsa_65_signature !== undefined ||
    c.ml_dsa_65_public_key !== undefined ||
    (Array.isArray(c.supported_algs) && c.supported_algs.includes(HYBRID_SIGNATURE_ALG));
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Generates a stateless challenge token using a secure internal HMAC secret.
 */
export async function generateStatelessChallenge(
  argsHash: string,
  serverSecret: string,
  alg: SignatureAlg = LEGACY_SIGNATURE_ALG,
): Promise<ChallengeEnvelope> {
  console.log("[generateStatelessChallenge] START generating challenge token.");
  const nonce = crypto.randomUUID();
  const expiresAt = Date.now() + 10000;

  console.log(
    `[generateStatelessChallenge] EXEC: Initializing HMAC components. Nonce: ${nonce}, Expires: ${expiresAt}`,
  );
  const encoder = new TextEncoder();
  const secretKeyData = encoder.encode(serverSecret);
  const suite = alg === HYBRID_SIGNATURE_ALG ? { alg } : {};
  const messageData = encoder.encode(challengeMessage({ nonce, expiresAt, argsHash, ...suite }));

  try {
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      secretKeyData,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    console.log(
      "[generateStatelessChallenge] EXEC: Key material imported into cryptographic subsystem context.",
    );
    const macBuffer = await crypto.subtle.sign("HMAC", cryptoKey, messageData);
    const serverMac = toHex(macBuffer);
    console.log(`[generateStatelessChallenge] EXEC: Server MAC successfully derived: ${serverMac}`);
    console.log("[generateStatelessChallenge] END challenge token generated successfully.");
    return { nonce, expiresAt, argsHash, serverMac, ...suite };
  } catch (err: any) {
    console.log(
      `[generateStatelessChallenge] CRITICAL ERROR inside server sign pipeline: ${err?.message}`,
    );
    console.log("[generateStatelessChallenge] END challenge token generation collapsed on fatal error.");
    throw err;
  }
}

/**
 * Validates the asymmetric signature challenge completely statelessly at the edge.
 */
export async function verifySignatureChallenge(
  args: Record<string, unknown>,
  meta: Record<string, unknown> | undefined,
  serverSecret: string,
): Promise<{ valid: boolean; error?: string }> {
  console.log("[verifySignatureChallenge] START cryptographic execution intent validation sequence.");

  if (!meta || !meta["org.paymentauth/credential"]) {
    console.log(
      "[verifySignatureChallenge] REJECTED: Mandatory org.paymentauth/credential properties omitted.",
    );
    console.log("[verifySignatureChallenge] END intent verification sequence aborted.");
    return { valid: false, error: "Cryptographic signature credential omitted from request metadata." };
  }

  const credential = meta["org.paymentauth/credential"] as CredentialMeta;
  const encoder = new TextEncoder();
  console.log("[BEGIN] Handshake.Negotiate");
  if (!isChallenge(credential?.challenge)) {
    console.error("[ERROR] Handshake.Negotiate malformed challenge");
    return { valid: false, error: "Security exception: Invalid challenge envelope context." };
  }
  const { signature, challenge, publicKeyRaw } = credential;
  const alg: SignatureAlg = challenge.alg ?? LEGACY_SIGNATURE_ALG;
  if (alg === LEGACY_SIGNATURE_ALG && showsPqcSupport(credential)) {
    console.error("[ERROR] Handshake.Negotiate downgrade refused");
    return {
      valid: false,
      error: `Downgrade refused: request a new challenge with supported_algs including ${HYBRID_SIGNATURE_ALG}.`,
    };
  }
  if (credential.alg !== undefined ? credential.alg !== alg : alg === HYBRID_SIGNATURE_ALG) {
    console.error("[ERROR] Handshake.Negotiate suite mismatch");
    return { valid: false, error: `Signature suite does not match the challenge (${alg}).` };
  }
  console.log(`[END] Handshake.Negotiate alg=${alg}`);

  // 1. Validation Window
  console.log("[verifySignatureChallenge] START validation window assessment.");
  const now = Date.now();
  const timeDifference = now - challenge.expiresAt;
  console.log(
    `[verifySignatureChallenge] Context metrics - Clock: ${now}, Token Expiry: ${challenge.expiresAt}, Delta: ${timeDifference}ms`,
  );
  if (timeDifference > 0) {
    console.log(
      "[verifySignatureChallenge] REJECTED: Token age exceeded validation threshold window contract rules.",
    );
    console.log("[verifySignatureChallenge] END intent verification sequence aborted.");
    return { valid: false, error: "Validation window expired. Challenge is invalid." };
  }
  console.log("[verifySignatureChallenge] END validation window verified clean.");

  // 2. Server HMAC authenticity
  console.log("[verifySignatureChallenge] START server-origin message authenticity check.");
  try {
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(serverSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const checkMacBuffer = await crypto.subtle.sign(
      "HMAC",
      cryptoKey,
      encoder.encode(challengeMessage(challenge)),
    );
    const calculatedMacHex = toHex(checkMacBuffer);
    if (calculatedMacHex !== challenge.serverMac) {
      console.log(
        "[verifySignatureChallenge] REJECTED: Server MAC verification failure. Token tampered or forged externally.",
      );
      console.log("[verifySignatureChallenge] END intent verification sequence aborted.");
      return { valid: false, error: "Security exception: Invalid challenge envelope context." };
    }
    console.log("[verifySignatureChallenge] END server authenticity validated successfully.");
  } catch (macErr: any) {
    console.log(
      `[verifySignatureChallenge] ERROR stalling inside HMAC validation loop: ${macErr?.message}`,
    );
    console.log("[verifySignatureChallenge] END intent verification sequence aborted.");
    return { valid: false, error: "Internal processing breakdown during context verification." };
  }

  // 3. Argument hash equivalence
  console.log("[verifySignatureChallenge] START tracking parameter signature hash equivalence.");
  const argsBuffer = encoder.encode(JSON.stringify(args));
  const hashBuffer = await crypto.subtle.digest("SHA-256", argsBuffer);
  const calculatedHashHex = toHex(hashBuffer);
  if (calculatedHashHex !== challenge.argsHash) {
    console.log(
      `[verifySignatureChallenge] REJECTED: Argument block modified post-sign. Expected ${challenge.argsHash}, got ${calculatedHashHex}`,
    );
    console.log("[verifySignatureChallenge] END intent verification sequence aborted.");
    return { valid: false, error: "Parameter mismatch. Transmitted arguments do not match signature hash." };
  }
  console.log("[verifySignatureChallenge] END parameter hash equivalence verified.");

  // 4. Asymmetric verification under the negotiated suite
  console.log("[verifySignatureChallenge] START importing edge key buffers.");
  try {
    if (typeof publicKeyRaw !== "string" || !/^[0-9a-f]{64}$/i.test(publicKeyRaw)) {
      throw new Error("Invalid Ed25519 public key");
    }
    const pubKeyBytes = Uint8Array.from(publicKeyRaw.match(/../g)!, (byte) => parseInt(byte, 16));
    const signatureBytes = fromBase64(signature, 64, "Ed25519 signature");
    const message = challengeMessage(challenge);
    const isVerified = alg === HYBRID_SIGNATURE_ALG
      ? await hybridVerify(message, {
        v: 1,
        alg,
        key_version: credential.key_version as number,
        ed25519: signatureBytes,
        ml_dsa_65: fromBase64(credential.ml_dsa_65_signature, 3309, "ML-DSA-65 signature"),
      }, {
        ed25519: pubKeyBytes,
        ml_dsa_65: fromBase64(credential.ml_dsa_65_public_key, 1952, "ML-DSA-65 public key"),
      })
      : await verifyEd25519(signatureBytes, encoder.encode(message), pubKeyBytes);
    if (!isVerified) {
      console.log(
        "[verifySignatureChallenge] REJECTED: payload signature checking failed verification.",
      );
      console.log("[verifySignatureChallenge] END intent verification sequence aborted.");
      return { valid: false, error: "Signature verification failed. Invalid signing key." };
    }
    console.log("[verifySignatureChallenge] SUCCESS: Handshake verified statelessly on edge perimeter. alg=" + alg);
    console.log(
      "[verifySignatureChallenge] END cryptographic execution intent validation sequence finalized.",
    );
    return { valid: true };
  } catch (err: any) {
    console.log(
      `[verifySignatureChallenge] CRITICAL ERROR inside signature verification system parsing thread: ${err?.message}`,
    );
    console.log("[verifySignatureChallenge] END intent verification sequence aborted.");
    return { valid: false, error: `Cryptographic processing exception: ${err?.message}` };
  }
}

/** Helper: SHA-256 hex digest of arbitrary JSON-serializable args. */
export async function hashArgs(args: Record<string, unknown>): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(args)));
  return toHex(buf);
}