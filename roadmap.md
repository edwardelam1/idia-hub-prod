# Roadmap

## Post-quantum cryptography (docs/PQC_CUTOVER_NOTES.md)
- [x] Step 0 and Phase 2: pinned library, hybrid suites, MCP handshake without silent downgrade, 11 tests, cutover notes; both functions deployed.
- [ ] Live hybrid handshake with a real API key — needs a key from the user.
- [ ] Phase 1 Vulture sealing — on hold by the user: no cold storage yet and The Vulture is not in use.
- [x] Phase 3: post-quantum signatures on webhooks and receipts, public signing keys, verification example.
- [x] Payouts start only from the Hub's queue at the recorded amount; repair tool restricted; outside tools limited to their own account.
- [ ] Remove Life's older copy of the payout service — must be done in the Life project.
- [x] Old admin keys removed from the committee scan and the unused function; app voice, feeds and inventory upload use the current public key.
- [x] Token distribution job uses the current key; 10 approved test sends (1,900 IDIA) completed.
- [x] Test sends #38-40 were refused with swapped amount/type; corrected retries #41-43 each sent 100 IDIA and were confirmed on Base (300 IDIA total).
- [x] Removed the failing 5-minute USDC check.

## Liability Token consistency and NFT provenance
- [x] Share receipt-bound token generation and browser-readable headers across AI, Marketplace, API/MCP, Vulture (including uploads) and Trust Utility; preserve intake/export boundaries and sandbox behavior. Utility replay retains stored tokens; intake verification reconstructs the original token.
- [x] Recognize all recorded NFT mint fields, link real transactions and refresh asynchronous mint results. Confirmed direct-transfer mints persist their transaction; 97 existing mint-flag-only receipts are no longer labeled unminted.
- [x] 69 regression tests and three Deno tests pass; all nine functions deployed; live invalid-key checks preserve authorization, expose CORS headers without issuing tokens, and mobile sign-in has no runtime errors. Compilation clean.
- [ ] Signed-in paid AI/API/MCP, provisioned Utility/Vulture intake and provenance UI acceptance — external unmanaged Supabase supplies no session or valid service/node credentials for these flows. Existing flag-only mints have no recorded token ID/transaction to link individually.

## Bundle handoff key conflict
- [x] Replace mixed public/service headers with matching service credentials; retain catalog pricing and controller authorization.
- [x] All 55 regression tests pass; deployed purchase function and confirmed invalid-token requests return 401; compilation clean.
- [ ] Live trusted handoff verification — no local service credential or authenticated test session is available; matching header behavior is regression-tested.
- [ ] Signed-in paid purchase/readback — external unmanaged Supabase supplies no test session.

## Repeated-ACA inventory correction
- [x] Distinguish measurement row identity from shared ACA provenance in purchase receipts and report reads; viewer pins exact row IDs.
- [x] Verify exact source rows and complete ACA lineage before charging; preserve historical receipts and show actionable purchase errors without navigation on total failure.
- [x] Real database check confirms 289 distinct measurements share one ACA reference, all verified; 60 tests passed, three functions deployed, unauthorized requests remain 401, compilation clean.
- [ ] Signed-in purchase/readback — external unmanaged Supabase supplies no test session; public browser checks show no runtime errors or overflow but cannot exercise the paid flow.

## Exact bundle inventory and contributor reporting
- [x] Bound full and selected-stream purchases to catalog counts; reject missing or partially verified inventory before billing. Historical receipts remain unchanged.
- [x] Add receipt-specific de-identified subject labels from canonical ACA ownership, contributor summaries and filtering without exposing identity fields; missing ownership stays unknown.
- [x] Correct controller gateway configuration while retaining in-code authorization; deployed invalid-token checks return the controller's own 401 response and authorization logs.
- [x] 57 regression/privacy tests passed; functions deployed and compilation clean; public phone/desktop checks show no runtime errors or overflow.
- [ ] Signed-in purchase and contributor report verification — external unmanaged Supabase supplies no authenticated test session; public browser checks reach splash only.

## My Reports spreadsheet and bundle charges
- [x] Charge verified catalog prices through trusted server handoff; historical ledger entries untouched. Function deployed; unauthorized calls return 401.
- [x] Read durable owner-scoped reports with exact receipt-specific measurements, refreshed on new receipts and every 30 seconds.
- [x] Build mobile-first sorting, layered search/date/stream/numeric filters, column controls, pagination, measured averages and honest provenance; download receipt metadata only.
- [x] All 43 tests pass, including 3 CR contract billing, company debit notifications and 1200-row report paging; latest compilation passes.
- [ ] Signed-in report selection and paid purchase verification — external unmanaged Supabase provides no authenticated test session; available phone/desktop checks reach splash only, without runtime errors or overflow.
- [ ] Licensed filtered measurement downloads — blocked on an implemented and verified receipt-scoped Liability Shield payload export; existing generic transfer action does not provide a safe licensed report download contract.

## Enterprise Marketplace production readiness (in order)
- [x] Foundation: active employee business roles independent of subscriptions; employee-based service provisioning; company-scoped Vulture node management with preserved creator attribution. Twenty regression tests pass; deployed unauthorized create/intake return 401; build passes.
- [x] Enterprise profile and tenant airlock (unprovisioned services stay hidden): company agreement, buyer requirements, wallet summary, MFA onboarding and organization-isolated gateway controls. Preserve hidden unprovisioned services and zero-PII identity rules.
- [x] Company-attributed Vulture billing: receipt insert and configured-rate charge are atomic; uploads preserve Personal/Pay Center selection across storage-trigger dispatch; automated nodes use the company reserve with active employee spending authority. Deployed both intake functions; invalid credentials return 401.
- [x] Credential workspace: owner-scoped API key reads, cryptographic generation, and canonical Protocol API register/list/test/disable webhook controls with in-memory credentials.
- [x] Receipt metadata exports: owner/AAL2-scoped audited CSV/NDJSON downloads; anchor details appear only for genuinely anchored Base receipts.
- [ ] Payload cleanroom exports — blocked on verified business source lineage; must retain the existing paid Liability Shield egress and not infer an export license from intake receipts.
- [ ] Signed-in enterprise/Vulture acceptance checks — external unmanaged authentication currently supplies no test session.
- [ ] Review 153 pre-existing Supabase security findings separately before launch; the receipt export RPC also has an intentional signed-in SECURITY DEFINER advisory (owner/AAL2 checks and auditing are enforced).

## Multi-pay-center wallets
- [x] Multi-department assignments and audited buying/spending permissions.
- [x] Personal / Pay Center purchase choices and confirmed USDC settlement routing.
- [x] Per-transaction spending selection and server-side department authorization for bundles, terminal, Best Friend, Liability Shield, utility settlement and hourly feeds.
- [x] 14 wallet/team tests and four feed tests pass; deployed invalid-token purchase/spend requests return 401; build passes.
- [ ] Verify signed-in assignments, selection and paid settlement — external unmanaged authentication supplies no test session; browser checks at 393/587/1280 reach only the splash boundary.
- [ ] Enable verified card-funded department credits — existing card path lacks verified provider settlement; unverified fiat credit minting is blocked.

## Mobile-first team status, photos, and IDIA KEY input
- [x] Put tappable access status first, using genuine grant/revoke dates without changing access actions.
- [x] Display linked profile photos through narrowly scoped team identity reads.
- [x] Format IDIA KEY dashes and validate format and registered-account matches automatically.
- [x] Seven key-format and access-date tests pass; public phone/tablet/desktop checks have no overflow or runtime errors.
- [ ] Verify actual roster, photos, status taps and account matching signed in — external unmanaged authentication provides no test session.

## Crazy Friend threat-defense upgrade
- [x] Expand eight agent profiles and show observation coverage separately from unverified signing-boundary enforcement.
- [x] Add registered-node, allowlisted mesh observations and deterministic alerts linked internally to genuine encrypted Vulture receipts; no security observations enter Marketplace analytics.
- [x] Strengthen normalized adversarial checks, local Mirror rule tests and fail-closed sweep query handling; protected controllers untouched.
- [x] Eight threat-rule tests and six forensic tests passed; deployed anonymous status and forged node access return 401; page build passes.
- [ ] Verify signed-in dashboard, observation intake and updated AI analysis — external unmanaged authentication has no test session, and no security producer is registered. Public desktop/mobile checks reach only the splash/sign-in boundary.
- [ ] Activate external signer, human-intent verifier, cross-chain verifier and threat-feed adapters — requires real external producers and signing-boundary integration.

## Bundle access and buyer-friendly catalog
- [x] Correct source-specific dataset projections; seven tests passed, function deployed, failing receipt's corrected database projection returns real measurements, unauthenticated reads return 401. Signed-in viewer verification remains blocked by external unmanaged authentication.
- [x] Restore canonical database bundle lookup and receipt-authorized real measurement viewing for health, lifestyle and vehicle sources.
- [x] Prevent invalid listings and preserve bundle identity across refreshes and archival; forbid hard deletion and duplicate active category/window listings.
- [x] Replace technical titles and inflated descriptions with factual measurement names at publication and in existing listings.
- [x] Four receipt/privacy regressions passed; deployed unauthorized reads return 401; latest build passes.
- [ ] Verify signed-in purchase and mobile dataset viewing — external unmanaged authentication has no available test session.
- [ ] Business measurement viewer — existing business source lacks the ACA hash linkage required for safe receipt-scoped reads; blocked on source lineage availability.

## Trading Desk overview and bundle filters
- [x] Replace disconnected overview metrics with compact live database inventory, catalog, account traffic and receipt summaries.
- [x] Remove the duplicate All Time filter from AI Bundles, preserving an unfiltered default.
- [x] Verify database aggregate access and current build; public page has no runtime errors or mobile horizontal overflow.
- [ ] Verify the signed-in overview and bundle filtering — external unmanaged authentication provides no test session.

## Equal-resource Marketplace pricing
- [x] Flatten eligible feature-feed sessions to 5 CR per topic-hour; all seven database regression assertions passed in the migration. Historical charges unchanged.
- [x] Replace legacy endpoint tier multipliers with real API/MCP consumption documentation; preserve existing access and organization provisioning.

## Feature feeds
- [x] Activate durable, privacy-safe live feed publishing and in-app viewing.
- [x] Add authenticated, resumable developer streaming and latest-packet endpoints.
- [x] Document exact verified metrics, privacy suppression, billing and provenance; unit tests, deployed auth-denial checks and database price assertions passed.
- [ ] Verify paid Realtime/SSE delivery and session reuse with a real account/API key — blocked by external unmanaged authentication; no signed-in test session is available.
- [ ] Release shared health counts — blocked until at least ten contributors explicitly grant feature_feed_health consent; currently zero.

## Protocol API history & monitoring
- [x] Cursor-paginated GET /v1/utility/receipts (date range, status, forward/back cursors) + docs on Base event logs / Hub export.
- [x] Live, robust Trading Desk Monitoring tab (time windows, endpoint/status breakdowns, 429s, live request log, webhook deliveries).
- [ ] Verify Monitoring and receipt paging with a real signed-in account and Identity Verification key — no signed-in test session available.

## Done
- Replaced the MetaMask relayer-approval path with an IDIA Life deep-link handoff (`src/lib/relayer-authorization.ts`).
- Wired the handoff into UniversalPurchaseScreen, SynapseTopUp, SynapsePurchaseModal and APIEndpoints.
- Hard 2-minute timeout + spinner always cleared; "insufficient USDC" now reads differently from "not authorized".

- IDIA Life now answers `idialife://authorize-relayer?owner=&relayer=&return=`: it shows an authorization screen,
  runs the one-time approval on the on-device wallet, warns on an owner mismatch, refuses a non-IDIA relayer, and
  returns to the Hub. Hub pins `return` to `https://hub.thebigidia.com` (Life only honours that host).

## LIDD Utility Intake (done)
- lidd_extraction_events table + profiles buyer diagnostic columns & weight trigger
- surveillance-api-intake edge function (x-api-key auth, Wix vault bridge, PII dropped)
- issue-extractor-key edge function (real franchise keys, SHA-256 hash stored)
- Utilities marketplace tab with balance + settlement via SynapsePurchaseModal

## Marketplace compact controls (done)
- Mobile 2 × 2 marketplace tool grid
- Title-only bundles with individual and bulk expand/collapse controls
- Trading Desk API Access moved into a fifth Marketplace panel; standalone sidebar entry retired
- Trading Desk summary reduced to compact side-by-side Staged Data and Active Bundles metrics

## Production custom selection (done)
- Real stream selections, proportional record pricing, server-side quotes, and matching source-record access

## Saved Searches and activity history (done)
- Unified Trading Desk, Best Friend AI, and Marketplace activity with exact Liability Shield receipt links
- Full input/result capture for new paid actions; honest receipt-only fallback for older egress records
- Compact mobile Egress Logs list with all receipt fields visible without horizontal scrolling

## Liquidity workspace redesign (done)
- [x] Built the tabbed liquidity slices and static Quick Actions bar
- [x] Matched v3 position presentation to v4 and placed it below v4
- [x] Removed the fee-tier panel and verified a clean build
## Liquidity inspector and mobile holdings (done)
- [x] Include live v4 value in the Your Position total
- [x] Show live Uniswap v4 and v3 pools in Pool Inspector
- [x] Prevent large Protocol Holdings totals from overlapping on mobile

## BIG IDIA Radio (done)
- [x] Display official Apple Music and Spotify playlist players side by side in the Master Console with the supplied logos and no client-side secrets.
- [x] Keep the console mounted across signed-in Hub pages so closing it does not stop playback.
- [x] Replace the dashboard banner with the supplied responsive artwork and a launch button; match the console surface to the artwork.


## Music account linking (Radio console)
- [x] Spotify sign-in: listening history, top artists/tracks, playlists & saved songs, full-song playback (Premium)
- [x] Apple Music sign-in with the same data capture where Apple allows it

## Marketplace mobile streamlining (done)
- [x] One-row header and five-segment tool selector on phones; descriptive cards kept on desktop
- [x] SQL Terminal: Editor/Results switch, Saved (n) quick list, single cost + actions row, info popover
- [x] AI Bundles: search, industry and filter in one row; micro time-window pills; icon collapse/expand
- [x] The Vulture: collapsible airlock specs; Uploader / Mesh Nodes / Ledger sub-tabs below desktop
- [x] Utilities: one-line balance + Settle card, compact key rows, collapsible integration specs
- [x] Trading Desk: compact header and swipeable sub-tab strip with active underline

## Crazy 8 role enforcement (done)
- [x] Reassign detectors to the official eight roles; Mirror runs real red-team probes
- [x] Cause-based alert titles and per-role report layouts in the Security pop-up

## CJIS hardening for The Vulture (done)
- [x] CJIS-isolated intake: ledger only, no analytics copy or marketplace bundles (mesh + uploads)
- [x] Notarization relayer: Merkle root of sanitized hashes anchored on Base, CJIS data stays off-chain
- [x] Law-enforcement identifiers added to the PII filter (shared by both intake paths)
- [x] AES-256 column encryption of ledger payloads and quarantine raw payloads (key in Vault)
- [x] Authenticator-app (TOTP) MFA gate + 30-minute idle lock on the Vulture console and mesh-nodes
- [x] Owner-scoped access to the provenance ledger and quarantine bucket for enterprise tenants
- [x] Mesh key lifecycle: no hard deletes, revoke/rotate/allowlist via mesh-nodes, audit to security_events, 90-day expiry

## Per-organization service provisioning (done)
- [x] C-suite toggles and prices Identity Verification Utility and The Vulture per business on Client Organizations
- [x] Marketplace shows each panel only to members of a provisioned business (C-suite/super admins always)
- [x] Intake enforces provisioning; utility matches staged at the org rate, Vulture batches billed at the org rate
- [x] Neutral "Identity Verification" wording replaces LIDD/surveillance language; new identity-verification-intake endpoint (old URL still works)

## Company Synapse wallet & pay centers
- [x] Pay centers: Org Admins add, deactivate/reactivate, remove (credits return to central wallet, members unassigned, history kept) and move credits.
- [x] Per-member pay center, spend and buy permissions in the profile panel, each change recorded in history.
- [ ] Route Top Up purchases into the company wallet and charge paid actions to the member's pay center — next step.
- [ ] Verify signed in — external unmanaged authentication provides no test session.
