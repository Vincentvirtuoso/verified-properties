# Affil Homes ↔ LEXTRACK Integration Report

**Inspection date:** 12 December 2026  
**Scope:** Read-only inspection of this repository's migrations, source code, Edge Functions, and documentation. No environment files were read. No credentials or secrets are included. This report describes repository code; it does not establish which migrations have been applied to a live Supabase project.

## Executive summary

Affil Homes uses Supabase Auth and Postgres with RLS. User IDs are Supabase Auth UUIDs, reused as `profiles.id`, buyer IDs, listing owner IDs, and company-member IDs. The database has property, enquiry/chat, and transaction schemas. The transaction schema is an incomplete remittance/commission workflow: it has only `pending_remittance`, `remittance_received`, and `disputed` statuses. No inspected code creates or completes a property-purchase transaction, records property-purchase payment verification, or marks a property `sold`. Consequently, purchase completion is **absent**.

The existing Paystack integration is for AI calling subscriptions. It does not support property purchases. Enquiry chat is implemented with RLS and database RPCs. AI browser-call code exists, but the call-history table referenced by the code has no creating migration in this repository; there is no evidence of persisted transcript or recording. LEXTRACK should treat Affil Homes data as an authenticated, server-to-server source and must not infer a completed purchase from an enquiry, an AI-call event, or `remittance_received`.

## 1. Supabase schema

### Profiles, roles, and identity

- `auth.users` is the authentication identity store. `public.profiles.id` is a UUID primary key referencing `auth.users(id)` with cascade deletion. `public.handle_new_user()` creates the profile on signup; `public.handle_user_email_update()` synchronizes email/confirmation state. See `supabase/migrations/001_initial_schema.sql`, `006_backend_foundation.sql`, and `016_profile_role_constraints.sql`.
- Application roles are `public.user_role`: `viewer`, `agent`, `company`. `profiles.active_role` is the current selected role; the later `profiles.roles` array (migration 016) represents granted roles. Agent/company verification is stored separately. Admin privileges use the separate `app_role`/admin-role tables introduced in migration 010 and extended by later admin migrations; they are not ordinary buyer/seller roles.
- Company membership is represented by `profiles.company_id`, `profiles.company_role` (`admin`/`member`), and `public.company_members` (`company_id`, `user_id`, role, permissions). Membership is synchronized/guarded by triggers and management RPCs. Relevant files: migrations `001`, `005`, `006`, `016`, `020`–`024`, `034`; helpers in `shared/supabase/roles.ts`, `shared/supabase/companies.ts`.
- A property’s `owner_id` is a profile UUID; `owner_type` is `agent` or `company`. In this schema a company listing is owned by the profile representing its company admin/member, with company authority derived from membership/permissions. The UUID is not an email or a LEXTRACK account identifier.

### Properties and listing state

`public.properties` (migration `001_initial_schema.sql`) contains UUID `id`, unique `slug`, title/description/type/category, `owner_id`, `owner_type`, `listing_purpose` (`rent`/`sale`), `status` (`draft`, `active`, `sold`, `rented`, `inactive`), price/currency, location, measurements, and counters. Later migrations add listing review and company-related safeguards. Related tables include `property_images` and `property_documents`.

The effective security model is built over migrations `006_backend_foundation.sql`, `013_admin_moderation.sql`, and `022_company_security_foundation.sql` and later integrity migrations. Public users can read active listings. Owners and authorized company listing managers can read/manage their listings subject to guards. Creating a listing forces ownership to the caller, default tier/counters, and prevents changing protected fields. Publishing requires appropriate verification and moderation approval. Admin moderation can approve/reject submissions; listing key changes can take an approved/live listing down for re-review. None of the inspected paths treats `sold` as purchase settlement.

Public listing RPCs include `get_public_listing_owners`, `get_public_listing_document_types` (migration `007_public_listings.sql`), and directory functions (migration `011_public_directory.sql`). These are scoped public display helpers, not a general transaction API.

### Enquiries and `inquiry_messages`

`public.inquiries` (migration `001_initial_schema.sql`) links `listing_id` to a property, `viewer_id` to the buyer profile, `assigned_cs_agent` to the listing owner/handler, optional `transaction_id`, status, and timestamps. `public.inquiry_messages` stores `inquiry_id`, `sender_id`, server-derived `sender_type` (`viewer`, `cs_agent`, `system`), `content`, and `sent_at`.

Migration `009_enquiries.sql` adds `stage`, buyer contact fields, message/content limits, uniqueness for one open buyer/listing conversation, and triggers. `create_enquiry(...)` reuses/creates an open enquiry and inserts the first message; migration `040_email_otp_enquiry_guard.sql` requires confirmed Auth email. `inquiries_before_insert()` accepts only active listings, rejects self-enquiry, assigns the listing owner, and sets safe initial status/stage. `inquiry_messages_before_insert()` checks participation, derives sender type, and blocks messages after closure. `get_my_enquiries()` provides a scoped inbox result. Migrations `039_manage_enquiries.sql` and `041_enquiry_realtime_and_read_state.sql` add company inbox/read-state/realtime helpers.

### Transactions and statuses

`public.transactions` in migration `001_initial_schema.sql` has `id`, `listing_id`, `inquiry_id`, `remitting_party_id`, `remitting_party_type` (`landlord`/`company`), `deal_value`, `remittance_amount`, currency, `status`, `remitted_at`, handler, notes, and timestamps. `transaction_status` has only `pending_remittance`, `remittance_received`, and `disputed`. It has no buyer/purchaser UUID column, payment provider reference, verified payment timestamp/actor, conveyance/closing status, or completed status. `inquiry_id` can be linked to a transaction, but the inspected app does not create one.

The initial transaction RLS policy allows reads by `remitting_party_id` or `handled_by_cs_agent`. No authenticated insert/update policy, transaction RPC, API route, or Edge Function for purchase settlement was found in the inspected code. Treat the table as a legacy or partial remittance concept, not a verified sale ledger.

### Property documents and storage

- `property_documents` (`001`) stores property ID, document type/title, `file_url`, uploader UUID, and upload time; migration `013_admin_moderation.sql` adds review status and review metadata. Owner/company-listing-manager RLS is defined in `001` and refined in `022`. Public property fetches deliberately omit the actual documents/files; `get_public_listing_document_types()` returns types only for active listings.
- Storage buckets created in `006_backend_foundation.sql`: `property-images` (public), `property-documents` (private), `company-documents` (private), `avatars` (public). Storage object policies in `006`, tightened/replaced by `024_company_registration_integrity.sql`, generally permit public reads only for public media and restrict private file access and uploads by the first path segment (`auth.uid()`). Admin-specific read policies exist for verification/registration documents in migrations `010`, `013`, and `024`.
- Property upload path: `client/app/api/properties/route.ts` uploads to `property-documents` and inserts `property_documents` rows. General upload helper: `shared/supabase/storage.ts` (`uploadUserFile`); private uploads return storage paths, not public links. Company registration uses `supabase/functions/submit-company-registration/index.ts`; admin/company UI requests short-lived signed links in `shared/supabase/admin.ts` and registration UI.
- `identity_documents` and `listing-videos` policies/storage handling are introduced in `013_admin_moderation.sql`; these concern identity review and listing media, not purchase contracts.
- AI training documents are referenced by `supabase/functions/documents-upload-url/index.ts` and `client/components/company/DocumentsPanel.tsx` via `ai_documents`, but no migration in the repository creates `ai_documents` or an AI-document bucket. Confirm live schema/bucket separately before relying on this path.

## 2. Authentication and authorization

The web client uses Supabase Auth email/password (`shared/supabase/auth.ts`: `signInWithEmail`, `signUpWithEmail`, OTP verification, password reset/update, `getCurrentUser()` via Auth `getUser()`). Signup metadata feeds the profile bootstrap trigger. Email confirmation is enabled in `supabase/config.toml`; migration 040 checks Auth’s `email_confirmed_at` for enquiries. Browser sessions are used for normal database calls. Server-side Supabase clients and middleware are in `shared/supabase/{client,server,middleware}.ts` and `client/proxy.ts`.

Buyer and seller identity uses UUIDs. For an enquiry, `inquiries.viewer_id` is the buyer’s `profiles.id`; `assigned_cs_agent` is set to the listing’s `owner_id`, the seller/agent handler UUID. `inquiry_messages.sender_id` is the same profile UUID for the sender. Company teammate rights are evaluated through `company_members` and permission functions such as `has_company_permission`, `can_manage_company_enquiries`, and `can_manage_company_listing`; a teammate does not become the listing owner by virtue of access.

RLS is authoritative for direct client access. Relevant policies include profile self-read/update (with later triggers protecting privileged fields), active-property public reads, owner/company listing access, enquiry participant reads/inserts, message participant reads/inserts, and transaction participant reads. Company inbox access is mediated by security-definer RPCs in migrations 039/041; company teammates can read team enquiries but replying is reserved for the assigned owner/agent. Do not trust client-supplied role, sender type, company ID, status, or identity claims without server-side verification.

## 3. Property purchase and status changes

### Implemented status paths found

- Listing creation/saving: `client/app/api/properties/route.ts`, `shared/supabase/properties.ts`; listing writes are guarded by `guard_property_write()` from migration `006_backend_foundation.sql` and later review guard logic in `013_admin_moderation.sql`.
- Submit for review/activate after approval: `submit_listing_for_review()` and admin moderation functions/triggers in `013_admin_moderation.sql`. Admin listing actions are called by `shared/supabase/moderation.ts` and admin UI. These set or restore `active` for a moderated listing.
- Unpublish: `admin_unpublish_property()` in `010_admin_and_publishing.sql` changes an active listing to `inactive` (later moderation workflow supersedes direct owner publication).
- Key listing/document edits can set a listing inactive/pending review: `guard_property_review()`, `property_documents_rereview()` in migration `013_admin_moderation.sql`.
- Company closure sets live listings inactive: `company_closure_listings()` in `031_company_closure.sql`.
- Enquiry status/stage: `inquiries_before_update()` in `009_enquiries.sql` lets the assigned agent update stage/status and lets the buyer cancel; there is a `deal_closed` enquiry status label, but that only describes the enquiry and is not a paid/legally completed property purchase. No inspected code uses it to mark a property sold or complete a transaction.
- Transaction status: only the schema enum/table and read policy in `001_initial_schema.sql` were found. No relevant transaction-changing caller was found.

### Purchase completion finding

No purchase checkout, purchase-completion RPC, transaction creation/settlement function, property-sale confirmation flow, or payment verification for a property purchase was found in the migrations, client/server routes, or Supabase Edge Functions inspected. No relevant code sets `properties.status = 'sold'`. **Purchase completion is absent in this repository.** The existence of `sold` in `property_status`, `deal_closed` in `inquiry_status`, and remittance states in `transaction_status` does not implement purchase completion. No payment verification is involved in a property sale in the inspected implementation.

## 4. Chat integration

The property contact form calls `createEnquiry()` in `shared/supabase/enquiries.ts`, which invokes database RPC `create_enquiry`. The DB reuses an existing open/in-progress buyer/listing enquiry or creates a new one and stores the first buyer message. Additional messages are rows in `public.inquiry_messages`; the before-insert trigger derives `sender_type` and enforces membership. Client methods for inbox/thread/message/stage live in `shared/supabase/enquiries.ts`; UI is `client/components/enquiries/EnquiryThread.tsx` and `client/app/(authenticated)/enquiries/page.tsx`.

RLS permits buyer and assigned agent access. For company-owned listings, authorized teammates receive scoped inbox/read access through `get_company_enquiries`, `get_company_enquiry_messages`, and `can_manage_company_enquiries`; the code documents teammates as read-only while the assigned agent can reply. Migration 041 adds private Realtime and read-state support. Buyer and seller UUIDs are `viewer_id` and `assigned_cs_agent`/`sender_id` as described above. Messages are not stored in a separate chat service.

## 5. Document integration

Use `property_documents` plus private bucket `property-documents` for property listing documents. The upload implementation is `client/app/api/properties/route.ts`; records reference the storage object using `file_url`/path. Access is owner or authorized company listing manager in RLS; storage object policies are separate and path-based. Public listing functions intentionally expose document types, not files. Admin review uses scoped signed URLs for verification assets (`shared/supabase/admin.ts`).

For LEXTRACK, do not rely on a stored path being a public URL. A trusted backend should first authorize the Affil Homes user and document/property relationship, then create a short-lived signed download URL or stream the file. Prefer returning only the minimum document metadata needed. Bucket access and database RLS must both be checked; a path alone is not proof of authorization.

## 6. AI voice agent

- `supabase/functions/start-enquiry-call/index.ts` is an Edge Function guarded by `AI_CALL_CHANNEL === "browser"`; it authenticates the caller, verifies they are `inquiries.viewer_id`, derives the listing slug from the database, claims a pending call, creates a LiveKit token and room name `enquiry-<id>`, and dispatches agent `affilhomes-enquiry`. It queries `.from("inquiries")` and `.from("enquiry_calls")`; the call row is linked by `inquiry_id`.
- `voice/agent.py` connects a LiveKit Agents session and uses `livekit.plugins.google` Gemini realtime model. It fetches public active listing details from `supabase/functions/get-listing-for-call/index.ts` with a shared tool-secret header; that endpoint queries only active properties and returns an allowlist of public fields. `voice/README.md` labels the telephony setup as scaffold/pilot and says real telephony calls are not wired/operational.
- `supabase/functions/start-enquiry-call/index.ts` and `shared/supabase/enquiries.ts` expect an `enquiry_calls` table; UI `client/components/enquiries/AiCallCard.tsx`/`EnquiryThread.tsx` can show status/duration/summary. Search of all repository migrations found **no migration creating `enquiry_calls`**. The code references completion/failure fields but no persisted transcript/recording writer or call-end handler was found. `voice/agent.py` logs transcribed utterances, but logs are not an application call transcript store. Summary/transcript examples in `client/data/enquiries.ts` and `client/data/mock-enquiry.ts` are fixture data.
- AI account billing/settings tables `ai_subscriptions` and `ai_call_numbers` are real schema from `033_ai_subscriptions_and_numbers.sql`; they represent subscriptions and configured phone numbers, not call history. `ai_documents` upload code exists but corresponding schema migration was not found.

Therefore: LiveKit/Gemini browser-call integration is partially implemented in source, but the expected call history persistence is incomplete in this repository. No durable transcript or recording persistence was identified.

## 7. Paystack payments

`supabase/functions/paystack-webhook/index.ts` verifies Paystack HMAC signatures and processes `charge.success`, `invoice.update`, `invoice.payment_failed`, and `subscription.disable`. It creates/updates `public.ai_subscriptions`, stores Paystack subscription metadata, handles a 7-day AI trial and plan renewals/grace periods, and may refund the trial charge after setting up recurring billing. The schema is in migrations `033_ai_subscriptions_and_numbers.sql`, `036_ai_subscription_paystack.sql`, and `037_ai_last_charge_reference.sql`; checkout/management functions include `supabase/functions/ai-subscribe/index.ts` and `ai-cancel/index.ts`.

These payments support Affil Homes AI calling subscriptions (starter/growth/business) only. No Paystack property-purchase initialization, property-purchase reference, purchase webhook, transaction verification, or association to `transactions` was found. Do not use AI subscription webhook events as evidence of a property purchase.

## 8. Source reference index

| Area | Main source references |
|---|---|
| Core tables/types/RLS | `supabase/migrations/001_initial_schema.sql` |
| Auth/profile guards, listing ownership and storage | `supabase/migrations/006_backend_foundation.sql`; `shared/supabase/auth.ts`; `client/contexts/AuthContext.tsx` |
| Company onboarding/membership | migrations `005_company_onboarding.sql`, `016_profile_role_constraints.sql`, `020_company_registrations.sql`, `021_company_member_invite.sql`, `022_company_security_foundation.sql`, `023_partnership_approval_integrity.sql`, `024_company_registration_integrity.sql` |
| Public listings | `supabase/migrations/007_public_listings.sql`, `011_public_directory.sql`; `shared/supabase/publicProperties.ts` |
| Enquiry/chat | `supabase/migrations/009_enquiries.sql`, `039_manage_enquiries.sql`, `040_email_otp_enquiry_guard.sql`, `041_enquiry_realtime_and_read_state.sql`; `shared/supabase/enquiries.ts`; `client/components/enquiries/EnquiryThread.tsx` |
| Listing moderation/status | `supabase/migrations/010_admin_and_publishing.sql`, `013_admin_moderation.sql`, `022_company_security_foundation.sql`, `031_company_closure.sql`; `shared/supabase/moderation.ts` |
| Property document upload | `client/app/api/properties/route.ts`; `shared/supabase/storage.ts`; migrations `001`, `006`, `013`, `022`, `024` |
| Voice/LiveKit/Gemini | `supabase/functions/start-enquiry-call/index.ts`, `get-listing-for-call/index.ts`; `voice/agent.py`; `voice/README.md`; `client/components/enquiries/AiCallCard.tsx` |
| AI subscription payments | migrations `033_ai_subscriptions_and_numbers.sql`, `036_ai_subscription_paystack.sql`, `037_ai_last_charge_reference.sql`; `supabase/functions/ai-subscribe/index.ts`, `ai-cancel/index.ts`, `paystack-webhook/index.ts` |

## 9. Recommended secure LEXTRACK integration

### Obtain authoritative data

Build an authenticated server-to-server read API in Affil Homes (or a narrowly scoped Supabase RPC invoked only by a trusted backend) that returns allowlisted, normalized property and transaction fields. It should query the live database and enforce current RLS/business authorization; public listing RPCs are suitable only for public active listing display. Include a stable Affil Homes UUID and `updated_at`/version for reconciliation. For transaction data, return only records backed by a new, explicit transaction workflow and verified settlement state. Until then, LEXTRACK must treat purchase/transaction completion as unavailable and must not infer it from enquiry status or listing status.

### Map identities safely

Do not match accounts by email alone or accept a UUID supplied by a client as proof of identity. Establish a user-initiated linking flow: authenticate the user independently to both systems, then have trusted backends exchange/verify short-lived, audience-bound assertions and store an immutable mapping such as `(affil_user_uuid, lextrack_user_uuid, linked_at, assurance/source)`. Require explicit consent, verify both account sessions server-side, prevent one Affil Homes identity from being silently reassigned, and audit link/unlink events. If using OAuth/OIDC, use a dedicated issuer/client and signed claims with issuer, audience, expiry, nonce, and subject validation. Affil Homes UUID remains the external subject; LEXTRACK owns its own user UUID.

### Gate purchase completion on legal clearance

The final completion operation should be a server-only, idempotent command. It should load the authoritative Affil Homes property and transaction by UUID, verify the property is still eligible and the buyer/seller/agent associations are correct, verify payment through the payment provider’s server-side API/webhook record (if purchase payments are later implemented), and validate a LEXTRACK clearance record by trusted server-to-server call. Clearance should be bound to the exact property, buyer, seller, transaction, and a version/expiry; require an approved status and record its source, checker, timestamp, and decision ID. Reject stale, missing, revoked, mismatched, or pending clearance. In one database transaction, persist the verified transaction completion and atomically change the listing state to sold, with uniqueness/locking to prevent double completion. Keep a durable audit trail and make retries return the already completed outcome. Never let browser code set clearance or `sold` directly.

### Ownership of required changes

**Affil Homes changes required:** design and migrate a complete purchase/transaction model (buyer UUID, seller/company UUID, amount/currency, payment provider/reference, payment verification state, clearance reference, lifecycle timestamps and audit); create server-authorized transaction APIs/RPCs; add verified purchase payment handling if Affil Homes collects funds; add a server-side LEXTRACK clearance verification client; implement an atomic, idempotent finalization function that checks clearance and payment before setting `properties.status = 'sold'`; add RLS and audit coverage; define a stable authenticated integration API; address the missing `enquiry_calls`/`ai_documents` schema mismatches if those features are intended to be live.

**LEXTRACK changes required:** expose an authenticated clearance decision API or signed, short-lived decision artifact bound to property/parties/transaction; define the legal checks and state transitions; provide revocation/version semantics and an audit log; validate Affil Homes callers and identity links; and return an unambiguous approved/denied/pending result. LEXTRACK should not update Affil Homes property state directly with client credentials.

Until these changes exist, the safe integration is read-only property/enquiry context plus account linking. Do not represent a purchase as completed or a property as sold based on the current Affil Homes schema.
