# Receipt provenance

- Use liability-token.ts to format and expose receipt tokens; relays preserve the authoritative downstream token rather than generating another one.
- Vulture tokens bind immutable intake receipt fields and Utility tokens bind committed validation receipts; neither implies payload export permission, an NFT mint, or a confirmed chain anchor.
- Keep validation tokens in the existing durable idempotency response so successful retries return the same token without introducing a second charge.
- virtuous-cycle.ts builds per-contributor impacts (buyer type/industry, potential uses) with no buyer identity; synapse-controller writes them to virtuous_cycle_impacts for Life to read.
- Post-quantum suites live in pqc-crypto.ts, always hybrid and tagged with alg/key_version; edge functions hold public KEM keys only, because the library is not independently audited and recovery keys stay offline. Update docs/PQC_CUTOVER_NOTES.md when a phase or wire format changes.
- Webhooks and receipts are signed through hybrid-signing.ts over the exact bytes sent, beside the unchanged HMAC header; key versions are appended, never replaced, so stored receipts stay verifiable.
- Database triggers and schedules read the admin key through get_service_role_key(), never as text, so rotation cannot break them or leak a key.
- Payouts start only from a pending settlement_queue row, claimed by its id with the stored amount, and never through a tool or request, because payouts never originate outside the Hub.
- mcp-edge-relay sends x-idia-user-id and edge-guard reduces the call to that user, so an API key never gains service authority.
