# Crazy Friend security integration contract

## Implemented boundary

The eight agents retain their fixed roles. Modern observations raise deterministic alerts immediately after real mesh intake, without waiting for a 30-minute sweep or calling an AI model. Existing scheduled checks and incident analysis remain in place. No changes are made to `synapse-controller` or `issue-extractor-key`.

Security producers send authenticated JSON to `https://mesh.thebigidia.com/intake` with `Authorization: Bearer <SUPABASE_ANON_KEY or session token>`, `x-api-key: <MESH_NODE_API_KEY>` and `Content-Type: application/json`. Only active mesh nodes explicitly registered by trusted administrators in `security_observation_nodes` may submit security observations. Existing Vulture provisioning and per-business billing still apply; no extra security charge is introduced.

Each event has `event_type: IDIA_SECURITY_OBSERVATION`, `kind`, `observed_at` (within the previous 30 minutes, maximum 60 seconds clock skew), and `metrics`. The allowed metrics are:

| kind | metrics |
| --- | --- |
| intent | proof_valid (boolean), replay_detected (boolean) |
| transaction | transaction_type (integer), custodial_target (boolean), authorization_count (integer) |
| nonce | signatures_in_window, window_ms, distinct_nonces (integers) |
| liquidity | outflow, baseline_mean, baseline_stddev (nonnegative numbers in the same unit/window), baseline_samples (integer), code_hash_changed (boolean) |
| cross_chain | source_finalized, proof_valid, execution_matches (booleans) |
| threat_intelligence | credential_exposure_verified, staging_indicator_verified (booleans) |

Unknown metrics, identifiers, secrets, raw prompts and transaction payloads are rejected. Source messages must never contain actual credentials. Observation rows deduplicate by original Vulture receipt and event index; arbitrary replayed batches are not financial authorization. Observations do not enter Marketplace analytics. CJIS-isolated input remains Vulture-ledger-only, and cannot generate these shared observations.

The original Vulture receipt is encrypted and append-only. The existing notary stages sanitized hashes and confirms their Merkle root on Base. A staged receipt is not yet an on-chain anchor. Shared status exposes only topic freshness; no node, tenant, payload or credential is returned.

## External dependencies — not active enforcement

- Gatekeeper needs an independent liveness/intent verifier bound to the actual transaction, nonce, chain, expiry and trusted signing authority; a reported boolean is not proof.
- Shield needs typed transaction rejection within the isolated signer, with an independently validated out-of-band hardware quorum if exceptions are ever enabled. Hub observations provide no exemption.
- Oracle needs actual signature-window counters and a queue-stop authority; credit ledger bursts cannot establish nonce spraying.
- Sentinel needs outflow samples in consistent windows/units, independently observed wallet code hashes and a refill-stop adapter. Resume must require internal IDIA C-Suite/super-admin cryptographic approval; external enterprise buyers never receive override authority.
- Guardian needs chain-specific finalized-proof verification and exact destination-execution binding, not a generic boolean schema check.
- Hunter needs a named, authorized threat-intelligence provider plus scoped credential-revocation and quarantine adapters. No credentials may enter a model or shared feed.
- Mirror local injection tests exercise matching rules, not end-to-end model robustness or inline Synapse blocking. Existing controllers remain untouched.
- Insight uses existing Vulture receipt/notary infrastructure; Project Aziz and CJIS/FIPS validation are not assumed.

No wallet, signing queue, identity or treasury lock is claimed until these integrations are independently verified. No historical incident in the supplied threat brief is asserted as fact by the dashboard.