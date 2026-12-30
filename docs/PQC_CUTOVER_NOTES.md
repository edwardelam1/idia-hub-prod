# Post-quantum cryptography: cutover notes

Audience: the team moving the Hub from Supabase to AWS. Last checked 2026-12-30.

## Decisions

| Topic | Decision |
|---|---|
| ML-KEM-1024 / X25519 secret key | Offline, air-gapped, split M-of-N. Never in Supabase, an environment variable, Vault, a table or CI. |
| AWS KMS / CloudHSM / enclave | Deferred to the AWS migration. |
| Build order | Step 0, Phase 2 and Phase 3 are done. Phase 1 is on hold: there is no cold storage yet and The Vulture is not in use. Phase 4 follows the AWS move. |
| Suites | Always hybrid: classical and post-quantum together, never post-quantum alone. |

**Still open:** the values of M and N, who the custodians are, and which hardware holds the shares.

## Status

| Phase | Scope | State |
|---|---|---|
| 0 | Pinned library, versioned suites, HKDF-SHA512 combiner | Built and tested |
| 2 | MCP handshake: `ed25519` and `ed25519+ml-dsa-65` | Deployed |
| 1 | Vulture payload sealing | **Not built, on hold.** Vulture still uses `pgp_sym_encrypt` with a Vault key in the same database |
| 3 | `X-IDIA-Signature-PQ` on webhooks and receipts | Deployed |
| 4 | KMS / HSM / enclave custody | Not built |

Nothing stored today is post-quantum encrypted. Phases 2 and 3 cover signatures only.

## Code map

- `supabase/functions/_shared/pqc-crypto.ts`: suites, envelope types, KEM, signatures.
- `supabase/functions/_shared/mcp_edge_handshake_validator.ts`: negotiation, downgrade refusal, verification.
- `supabase/functions/_shared/hybrid-signing.ts`: webhook and receipt signatures, published keys, reference verifier.
- `supabase/functions/protocol-api/index.ts`: signs receipt responses; `GET /v1/signing-keys`.
- `supabase/functions/mcp-edge-relay/index.ts`: `tools/challenge`, `initialize`, premium gate.
- `supabase/functions/mcp-manifest/index.ts`: advertises suites under `handshake`.
- `supabase/functions/import_map.json`: Deno pins. Keep the version equal to `package.json`.

`.lovable/mcp/manifest.json` is deliberately unchanged. It is generated from `src/lib/mcp`, a separate
OAuth server that does not use this handshake, and hand edits are overwritten.

Run the tests:

```sh
deno test --allow-env --allow-net --import-map supabase/functions/import_map.json \
  supabase/functions/_shared/pqc-crypto_test.ts \
  supabase/functions/_shared/hybrid-signing_test.ts \
  supabase/functions/_shared/mcp_edge_handshake_validator_test.ts
```

## Wire formats (ports must match byte for byte)

`frame(...)` prefixes each field with its length as 4 bytes, big-endian. Text is UTF-8.

**KEM, `x25519+ml-kem-1024`**

- `ikm = x25519_shared (32) || ml_kem_shared (32)`, used only as HKDF input, never as a key.
- `salt = "IDIA-HYBRID-KEM-V1"`
- `info = frame(alg, key_version, x25519_ephemeral, ml_kem_ciphertext, recipient_x25519, recipient_ml_kem, context)`
- Output: 32 bytes, HKDF-SHA512, used as the AES-256-GCM wrapping key.
- ML-KEM does not report tampering. It returns a different key, so the AES-GCM tag is what detects it.

**Signature, `ed25519+ml-dsa-65`**

- Both algorithms sign `frame("IDIA-HYBRID-SIG-V1", alg, key_version, ed25519_public, ml_dsa_public, message)`.
- ML-DSA also uses the context string `IDIA-HYBRID-SIG-V1`. Both signatures must verify.

**MCP handshake**

1. Client calls `tools/challenge` with `params.supported_algs`. Omitting it keeps legacy Ed25519.
2. If the list includes the hybrid suite, the challenge carries `alg` and the server MAC covers it.
3. The signed `message` is `nonce:expiresAt:argsHash` (legacy) or `v2:<alg>:nonce:expiresAt:argsHash` (hybrid).
4. The credential in `_meta["org.paymentauth/credential"]` adds `alg`, `key_version`,
   `ml_dsa_65_signature` and `ml_dsa_65_public_key` (base64) to the existing fields.

**Webhook and receipt signature, `X-IDIA-Signature-PQ`**

- Value: `t=<unix>,kv=<key version>,alg=ed25519+ml-dsa-65,ed25519=<base64>,ml-dsa-65=<base64>`, about 4.6 KB.
- `message = "<purpose>.<t>.<raw body>"`, where purpose is `webhook` or `receipt`, signed as above.
- Webhooks keep the original `X-IDIA-Signature` HMAC header, unchanged, with the same `t`.
- Key derivation: HKDF-SHA512 over the `IDIA_SIGNING_SEED_V<n>` text, `salt = "IDIA-HYBRID-KEYGEN-V1"`,
  `info = frame("ed25519" or "ml-dsa-65", key_version)`, 32 bytes for each algorithm's key generation seed.

## Webhook and receipt signatures

- **Signed:** every webhook, successful live Protocol API receipt responses (validate, receipts, ingest, verify),
  and the Liability Shield transfer response. **Not signed:** sandbox answers, errors, and results relayed over MCP,
  because the relay re-wraps the body.
- The signature is not stored. Customers keep the header and exact body; a receipt fetched again is signed again.
- **If the seed is missing, the header is left out** and an `[ERROR] HybridSigning` line is logged. The operation still completes.
- **Rotation:** add `IDIA_SIGNING_SEED_V2`, append `2` to `KEY_VERSIONS`, redeploy the three functions. Keep V1 published
  while customers may still verify old receipts. Replacing V1 in place makes existing signatures unverifiable.
- **AWS:** a KMS ML-DSA key cannot be derived from this seed. Publish KMS keys as a new version and carry V1's public
  keys over as constants, so the seed can be destroyed. Confirm KMS accepts the ML-DSA context string first.
- Customers should store the public keys. Fetching them for every check trusts the TLS connection instead.

## Known limits of the handshake

1. **Keys are not registered.** The client sends its own public key, so a valid signature proves it holds *a*
   key, not that it is the account's key. Hybrid signatures do not fix this. Register each account's public
   keys and `key_version`, then require a match.
2. **Downgrade refusal relies on what the client says.** A party that can rewrite every message can hide
   post-quantum support. Registered keys close this too, by recording that an account must use hybrid.
3. **Replay within 10 seconds.** Challenges are stateless and not single-use. Add a nonce store before relying
   on this for actions that must happen once.
4. **Account binding (done, keep it in ports).** The relay refuses arguments naming another account and sends
   `x-idia-user-id`. `_shared/edge-guard.ts` then gives the call only that user's authority, not the service's.

## Payouts

Payouts start only from a `settlement_queue` row. The service claims the pending row by its random id and uses
the amount stored there; nothing in the request sets an amount. Keep this in the AWS port, for example with a
private queue. **The Life project holds an older copy of `idia-circular-settlement` without this check.** Both
projects deploy to the same backend, so deploying Life's copy would undo it. Remove it there.

## Phase 1: sealing Vulture payloads

Do not start until the key ceremony has run and a test record has been recovered from shares.
Otherwise new records are sealed with no proven way back.

1. Generate the key pair offline, split the secret key, and publish only the public key with `key_version = 1`.
2. Generate the row id before insert and use `table:row_id` as the KEM `context`, so envelopes cannot be moved between rows.
3. For each row: random AES-256-GCM data key, encrypt the payload, wrap the data key, store the envelope.
4. Keep `business_id`, `created_at`, `sanitized_hash`, `record_count` and billing columns readable. Billing,
   indexing and Base anchoring use them.

What will break or leak if missed:

- **Two services write payloads:** `mesh-telemetry-intake` (ledger and quarantine) and `vulture-sanitization-agent`
  (ledger). `protocol-api` forwards to the first.
- **`vulture_encrypt_payload()`** encrypts anything placed in `payload`. Sealed rows must bypass it without
  weakening the rule that a payload is required.
- **`vulture_read_payload()`** cannot open sealed rows, so the Inspect view needs a sealed state and an
  audited envelope export.
- **`prevent_vulture_mutation()`** lists immutable columns by name. Add every new envelope column.
- **Other readable copies remain.** Non-CJIS rows are also written to `mesh_telemetry_events`, and uploaded files
  stay in their storage bucket. Sealing the ledger alone does not protect these.
- **`sanitized_hash` is a hash of the plaintext.** Small or predictable payloads can be guessed and confirmed from it.
- **Backups** made before cutover still hold the old ciphertext and Vault key.

Both Vulture tables were empty on 2026-12-29. If they still are at cutover, no old rows need converting.

## Library caveats

`@noble/post-quantum` 0.8.1 is self-audited (at 0.6.1), not independently audited, and makes no constant-time claim.

- Verifying and encapsulating use only public keys, so they are acceptable in edge functions.
- Signing and decapsulating use secret keys: never in a browser, and not on shared hosts long term.
  Phase 3 signs in edge functions until KMS. That seed can forge signatures but decrypts nothing.
- Upgrades are deliberate. Change `package.json`, both lockfiles and the import map together, then run the tests.
- `package-lock.json` needs `npm install --package-lock-only --legacy-peer-deps`. It had fallen behind
  `package.json` and was resynced with this work, which is why its diff is large. `bun.lock` is the one in daily use.

## AWS

- KMS offers `ML_KEM_1024` keys with Encapsulate and Decapsulate, and ML-DSA signing keys:
  <https://docs.aws.amazon.com/kms/latest/developerguide/pqkeys.html>
- KMS returns the ML-KEM shared secret only. The X25519 half and the combiner still run in our code, ideally in an enclave.
- We have not confirmed that an offline ML-KEM key can be imported into KMS. If not, use a new KMS key with a
  new `key_version` and re-wrap data keys at the offline station. Payloads need no re-encryption.
- Moving everything to KMS removes the protection that a cloud compromise cannot decrypt the archive.
  Consider KMS for operational data and offline M-of-N for the Vulture archive.
- **Supabase API keys:** the legacy `anon` and `service_role` keys were disabled on 2026-06-03. Database jobs read the
  current secret key with `get_service_role_key()`. Never paste a key into a trigger, function or schedule. Two places
  still hold a disabled key, awaiting the owner's decision: `distribution.trigger_processor()` (13 test distributions
  are pending and a working key may send them) and the `usdc-reconcile-5min` schedule (its source is in no project).
- Move `MCP_HANDSHAKE_SECRET` to Secrets Manager. Challenges last 10 seconds, so rotating it is low risk.
