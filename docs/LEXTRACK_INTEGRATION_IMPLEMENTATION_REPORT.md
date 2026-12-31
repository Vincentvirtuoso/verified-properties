# Affil Homes / LEXTRACK Backend Implementation Report

**Status date:** 12 December 2026  
**State:** Safe Affil Homes foundation implemented; live LEXTRACK identity and clearance verification remain blocked on the exact external contract. No deployment or production migration was performed.

## 1. Existing architecture discovered

Affil Homes uses Supabase Auth UUIDs as `profiles.id`, buyer UUIDs (`inquiries.viewer_id`), listing owner UUIDs (`properties.owner_id`), and membership identities (`company_members.user_id`). The existing `transactions` table is a remittance record with statuses `pending_remittance`, `remittance_received`, and `disputed`; it has no buyer column, payment-provider reference, completed state, or legal-clearance reference. The repository has no property-purchase completion path or property-purchase Paystack flow.

Enquiries and messages are implemented in Postgres (`inquiries`, `inquiry_messages`) with RLS, participant guards, and RPCs. The voice Edge Function already referenced `enquiry_calls`, but no migration created that table. Voice agent uses LiveKit and Gemini; transcript snippets were logged to worker logs, but there was no transcript/recording persistence implementation. Property documents use `property_documents` and the private `property-documents` bucket.

No LEXTRACK repository or exact identity assertion, authentication, context request, clearance signature, revocation, or expiry contract was available in the Affil Homes workspace. The previous Affil Homes inspection report is at the project root as `LEXTRACK_AFFIL_HOMES_INTEGRATION_REPORT.md`; it does not contain LEXTRACK’s wire contract.

## 2. Files changed

- `supabase/migrations/043_lextrack_integration_foundation.sql` — one-time identity challenges, identity links, append-only audit tables, clearance verification references, private call history, private recordings bucket, and sale guards.
- `supabase/functions/_shared/lextrack-contract.ts` — typed identity/clearance adapter boundary. Verification fails closed until the actual LEXTRACK contract is implemented.
- `supabase/functions/start-lextrack-link/index.ts` — authenticated, user-bound challenge creation; returns a ten-minute challenge, stores only its SHA-256 hash, and rejects existing/revoked links.
- `supabase/functions/confirm-lextrack-link/index.ts` — validates caller and challenge ownership, expiry and one-time state, then delegates assertion verification. At present it returns `503 lextrack_assertion_contract_unconfigured` because no approved verifier is available.
- `voice/agent.py` — stops writing caller transcript text into worker logs. It logs only transcript length/finality; no transcript is fabricated or persisted.
- `supabase/tests/lextrack_integration_foundation.test.sql` — SQL regression script for challenge visibility, call participant visibility, automatic call-row creation, and sale guard.
- `supabase/tests/admin_moderation.test.sql` — updates its sold-listing expectation to reflect the new fail-closed sale guard.
- `docs/LEXTRACK_INTEGRATION_IMPLEMENTATION_REPORT.md` — this implementation report.

## 3. Migrations added

`043_lextrack_integration_foundation.sql` adds:

- `external_identity_link_challenges`: challenge hash, owning Affil Homes UUID, expiry, consumed state, and replay protection.
- `external_identity_links`: provider, Affil Homes UUID, stable LEXTRACK subject UUID, active/revoked status, and verified assertion metadata. Unique constraints allow one link per identity and prevent assertion replay. Revoked identities cannot silently relink.
- `external_identity_link_audit` and `lextrack_context_access_audit`: private append-only audit records.
- `lextrack_clearance_verifications`: server-only record of exact property/buyer/seller/transaction/case/decision/version and assertion references. It stores a payload hash and verifier identity; it does not itself validate a signature.
- `enquiry_calls`: one private call-history row per enquiry, participant UUIDs, call lifecycle timestamps/status, summary, transcript metadata, and recording metadata. Existing enquiries are backfilled and new enquiries create pending rows. Call identity fields are guarded against mutation.
- Private `enquiry-call-recordings` bucket. No public read policy is added.
- RLS permits only the buyer, assigned seller/handler, or authorized company enquiry manager to read a call row. Writes are reserved for trusted server code.
- A property status trigger blocks creating a property as sold and blocks transitioning a property to sold without a latest, unexpired approved clearance record matching the property owner and the buyer on the related inquiry/transaction. Authenticated users cannot directly mark listings sold.

The clearance table is not populated by any function until cryptographic validation is implemented. The guard therefore fails closed for normal flows. The migration has not been applied to any database.

## 4. Endpoints / Edge Functions

### `start-lextrack-link`

Requires a valid Supabase Auth bearer token. It derives the Affil Homes UUID using `auth.getUser()` and ignores any browser-supplied user ID. It creates a random one-time challenge, stores only SHA-256, expires in ten minutes, and records challenge creation. It rejects active or revoked existing mappings.

### `confirm-lextrack-link`

Requires an authenticated Affil Homes user and a challenge owned by that same UUID. It rejects unknown, expired, or consumed challenges. The confirmation calls `verifyLextrackIdentityAssertion` before `confirm_external_identity_link`, which atomically locks and consumes the challenge and writes the link/audit record. The verifier currently fails closed, so no identity link can be confirmed until LEXTRACK’s exact signed assertion format and key-discovery/verification rules are agreed and implemented.

### `get_legal_context`

Not implemented. An attempted broad service-role context endpoint was rejected by automatic approval review because it would export private documents and party details before the LEXTRACK authorization and exact payload contract were defined. This action was not retried through another route. It remains blocked pending the user’s authorization for that sensitive export and a finalized contract that limits the data and establishes the caller’s identity. The required contract is detailed below.

### Purchase completion

No completion Edge Function or RPC is enabled. A real completion path requires verified LEXTRACK clearance and cannot be claimed operational based on the current stub. The database guard protects the `sold` transition until a validated clearance verification and server-only atomic finalizer are added.

## 5. Identity-linking protocol

Implemented Affil Homes side:

1. User signs in to Affil Homes; Edge Function validates the Supabase session server-side.
2. Affil Homes issues a random challenge bound to the authenticated profile UUID and stores only its hash with ten-minute expiry.
3. User obtains an assertion from LEXTRACK proving control of the corresponding LEXTRACK identity and binding the exact challenge.
4. Affil Homes verifier validates signature, issuer, audience, expiry, subject UUID, challenge, and assertion ID replay.
5. A service-role-only SQL function consumes the challenge under row lock and writes the immutable mapping/audit event.

Step 3 and verifier rules cannot be connected without LEXTRACK’s actual contract. Do not treat the generated challenge as proof of an external identity. No user ID from the browser is used as identity proof. Relinking is rejected pending a separately authorized recovery flow.

## 6. `get_legal_context` contract required

Before enabling an endpoint, agree on:

- LEXTRACK caller authentication: issuer, audience, token format, signature algorithm, JWKS/key rotation, expiry, nonce/replay ID, and request signing.
- How an external subject maps to the authenticated Affil Homes UUID and whether the user or a designated service account is the requester.
- Request identifiers: required property, inquiry, transaction, and case UUIDs; whether the service may retrieve by a subset or only an exact bound tuple.
- Approved response fields and retention rules for buyer/seller names, property fields, enquiry/chat content, AI summaries/transcript metadata, and timestamps/version.
- Which document types can be accessed and how a short-lived signed URL is delivered, expiry set, and access audited.
- Company teammate/agent eligibility and seller identity representation.

The endpoint must then resolve the active identity link, authorize exact buyer/seller/company participation, cross-check transaction/property/inquiry joins, filter fields, create only short-lived document URLs after authorization, and audit success/failure. It must not expose credentials or a generic service-role export interface. No endpoint or API connection is live now.

## 7. Clearance-validation contract required

`_shared/lextrack-contract.ts` defines the expected typed data boundary but intentionally throws `LextrackContractUnavailable`. The finalized signed payload must bind at least issuer, audience, assertion ID, property UUID, buyer UUID, seller UUID, transaction UUID, legal case UUID, decision UUID/version, decision, issued/expiry timestamps, and audit reference. The server must validate signature/key rotation, issuer/audience, freshness, replay, exact tuple equality, and whether the decision was superseded or revoked. The signature or signed payload must be retained/audited safely; a browser-supplied `approved` boolean is never sufficient.

No key, URL, signing format, expiry policy, or hardcoded approval response has been added. Clearance expiry is honored from a verified `expires_at` when supplied; LEXTRACK must define whether no expiry is allowed.

## 8. Purchase completion workflow

Current state: **blocked and not operational**. The new guard denies client-side sold transitions and requires a matching latest approved clearance verification for trusted server transitions. There is not yet a service-only function that validates a LEXTRACK signature and atomically completes a purchase. No payment requirement, payment flow, legal fee, or commission rule has been invented. `remittance_received` and enquiry `deal_closed` are not considered purchase completion.

After contract alignment, add a server-only idempotent finalizer that verifies the signed clearance and exact tuple, records the verified assertion, locks the property/transaction, rejects already-sold or mismatched state, and changes the property to sold atomically. If the transaction model is expanded, add an explicit completed state and buyer linkage through a new sequential migration. Preserve existing remittance semantics until product requirements specify otherwise.

## 9. Voice-agent persistence

The `enquiry_calls` schema was missing despite references from `start-enquiry-call` and client code. Migration 043 adds it, creates one pending call row for each enquiry, and scopes reads to participants/company managers. The existing Edge Function can now claim the pending row and set `in_progress`/room metadata.

No call-end callback, transcript writer, recording uploader, retention period, or participant consent flow exists. `transcript_metadata` and private recording metadata columns are foundation only; nothing fabricates values. The voice worker no longer logs utterance contents. Recording bucket is private and has no public object policy. Implement recording/transcript ingestion only after consent, retention, provider callback, and access contracts are approved.

## 10. Security measures

- Authentication identity comes from Supabase `getUser()`, never a supplied user UUID.
- Challenge data is unpredictable, hash-only at rest, expiring, bound to one user, and consumed once under a row lock.
- Link tables, clearance verifications, call writes, and audit writes are unavailable to anon/authenticated table writes; service role is server-only.
- Identity and context audit tables are append-only and private.
- Call history is private and participant-scoped; recording bucket remains private.
- Property sold transitions require an exact approved, current clearance tuple and cannot be performed by authenticated client sessions.
- External assertion verification fails closed until a real verifier exists.
- The broad `get_legal_context` export was not implemented after automatic approval review rejected the action for insufficiently specified external authorization and payload scope.

## 11. Tests and validation

The client typecheck was run with `tsc --noEmit -p client/tsconfig.json` and failed on existing client errors: `livekit-client` cannot be resolved in `client/components/enquiries/AiCallCard.tsx`, followed by implicit-`any` errors for `track` and `p` on lines 81 and 86. This check does not typecheck Deno Edge Functions. The environment did not expose `supabase`, `psql`, or `deno`, so SQL tests, Edge Function typechecking, and the SQL migration could not be executed. The root package has no test script. A Next production build was not run because Next build loads dotenv files automatically, which conflicts with the instruction not to read `.env` files. `git diff --check` ran and reported no whitespace errors (only a CRLF normalization warning for the edited SQL test).

## 12. Missing requirements / owner decisions

- LEXTRACK identity assertion issuer, audience, signing key/JWKS, payload schema, challenge claim, and replay semantics.
- LEXTRACK request authentication and approved legal-context field allowlist/destination.
- Clearance signature format, revocation/supersession lookup, expiry policy, and exact case/decision binding.
- Whether legal context may include message bodies, seller contact data, document URLs, AI summaries, or recording metadata.
- Voice-call consent and retention policy, plus LiveKit completion/recording callbacks.
- Transaction lifecycle design and any future payment requirements. None are inferred here.
- Authorization for a narrowly scoped service-role context endpoint after the data contract is finalized.

## 13. Next steps to connect to LEXTRACK

1. Share the actual LEXTRACK identity-link and legal-clearance API/schema contract with Affil Homes implementers.
2. Agree on request signing/token validation, issuer/audience, key rotation, replay handling, and claim lifetimes.
3. Approve the legal-context response field allowlist and private document access policy.
4. Implement the verifier in `_shared/lextrack-contract.ts`; add verifier contract tests using real test keys and signed fixtures.
5. Implement `get_legal_context` only after the authorization and response scope are approved.
6. Add the service-only clearance ingestion/finalization RPC, tie it to verified tuple values, and test valid/invalid/expired/revoked/superseded assertions and idempotency.
7. Apply migration 043 in a nonproduction Supabase test database, run SQL tests and workspace checks, review the generated diff, then schedule production migration separately.
8. Add call-end and consent-aware transcript/recording persistence only after the voice provider contract and retention policy are decided.

## 14. Endpoint/API alignment status

Only Affil Homes challenge creation and fail-closed confirmation endpoints exist. The following are not live: external identity assertion verification, LEXTRACK-to-Affil server request authentication, `get_legal_context`, clearance signature verification, purchase completion, transcript persistence, and recording persistence. No endpoint has been fabricated or claimed as connected.
