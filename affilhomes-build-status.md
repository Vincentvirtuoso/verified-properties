# Affilhomes Build Status

Last updated: 2026-11-21

## Completed

### AI calling: phases and environment

- **Phase 0 (environment and secrets)**
  - Voice worker moved to `/voice-test` (old `/voice` deleted)
  - `livekit-agents` and `livekit-plugins-google` pinned to 1.8.13
  - Python 3.12 venv in use
  - LiveKit and listing secrets rotated
  - Gemini key rotated (2026-11-18)
  - DNS fix on Wi-Fi (8.8.8.8 / 1.1.1.1) resolved cold lookup failures
- **Phase 1 (enquiry call UI and flow):** `AiCallCard` exists in the enquiry thread; end call works
- **Phase 2 (voice quality and stability):** not started (see Pending)
- **Phase 3 (owner scope and limits):** owner scope and monthly-minute enforcement written in chat

### Database and functions

- `enquiry_calls` table created; `init_enquiry_call` and `create_enquiry` migration run and tested
- `start-enquiry-call` edge function written (browser call, token-based dispatch)
- Own-listing check confirmed (database trigger refuses enquiries on own listing)
- Listing lookup works (`get-listing-for-call` returns active listings only)
- Voice works end to end in `voice-test` (greeting, listening, listing price answered)
- Text answers verified on `gemini-3.1-flash-lite` (price, rooms, generator, disclosure, bank details refused)

### Product decisions locked

**Tiers and limits**

- Limits are monthly only: minutes and simultaneous calls per tier
- No per-enquiry attempt cap
- Tier limits live in one shared module, not the billing page
- Starter: ₦100,000/month, 300 min, 5 simultaneous, 1 number, no document training
- Growth: ₦200,000/month, 1,000 min, 10 simultaneous, 1 number, document training
- Business: ₦400,000/month, 2,500 min, 10 simultaneous, 3 numbers, document training
- Pro plan (₦300,000) removed; AI features come only through AI tiers
- Monthly period follows billing period; minutes count from completed calls

**Trial and billing**

- Trial: chat only, 7 days, ₦50 card check refunded when trial starts, then chosen tier bills
- Trial chat capped at 50 messages
- Upgrades take effect immediately (prorated); downgrades and cancellations at period end

**Scope and access**

- Owner for AI scope: company if listing belongs to company, otherwise posting individual
- Agents at a company see the company's live listings
- A firm can exclude individual agents' listings from AI scope
- Owners cannot enquire on own property; for company listings, no company member can
- Calls go to +234 numbers only

**Call behaviour and compliance**

- Intro pattern: "Hello, I'm {name}, the {role}, calling on behalf of {company}."
- AI discloses it is a virtual assistant in every intro (disclosure wording fixed for now)
- Custom intro templates: Growth and Business only; Starter uses default
- Sales style: Growth and Business; Starter keeps neutral answer-and-stop style
- Agent roles: fixed list of about 10 to 30 options, managed by admin
- Transaction stages: seven-stage Victoria list (Inquiry, Appointment, Inspection, Verification, Negotiation, Documentation, Payment and completion)
- FAQs on every tier; documents on Growth and Business
- Uploaded documents go to admin review before the AI uses them

**Seeker experience**

- Seeker sees same summary as agent; cannot edit; original kept for audit
- Seeker "Something's wrong" flag creates a correction note; does not block or re-call
- Deletion request removes summary and transcript; keeps enquiry

**Telephony**

- Telephony: Africa's Talking (Telnyx dropped)
- Browser call through LiveKit is the current path (no real phone dial yet)

## In Progress

- Call button does not return after a call (row stuck in `in_progress`; not confirmed fixed)
- `enquiry_calls` unique constraint on `inquiry_id` being dropped so each attempt gets its own row (not confirmed run)
- Owner-scope code and monthly-minute enforcement in `start-enquiry-call` (written, not confirmed deployed)
- `ContactForm` and `AiCallCard` wiring in `/enquiry` (in progress)
- Tier split for new features (draft; Starter / Growth / Business feature lists)
- Intro template configurability per owner (disclosure part stays required)

## Pending

### AI calling

- Phase 2: price wording check, closing-question removal, pace and accent tuning (`GEMINI_VOICE` / `GEMINI_LANGUAGE`), 1008 inactivity drop fix and reconnect
- Port `voice-test` changes back into the main worker once stable
- Live phone dial (SIP step) deferred until calls approved and consent design done
- Africa's Talking: confirm whether NGN 3 SIP rate replaces or adds to local outgoing rate (NGN 15 / 20)
- Africa's Talking voice sandbox not operational; tests need a paid production account
- Pilot of 50 to 100 test calls before full rollout
- Decision: whether live phone path uses paid voice option (needs spend and consent approval)
- Outbound greeting wording vs buyer-started wording
- Whether Starter gets sales style
- Follow-up triggers (Business only) wait for consent design
- Inspection dates collection from listers (CEO suggestion; not designed)
- Property Intelligence Layer: verification source, review gate, area unit (proposed)
- Confirm LiveKit credentials rotation was completed (pasted in chat)
- Top-up pricing and unused minutes rules (top-ups suggested at ₦100/min)
- Company remittance: 10% base and naira per boost credit not decided
- Whether agent and company accounts can pay for AI calling (note only; conflicts with Pro-only lock in old notes)
- Google Cloud billing for planned voice path (STT, TTS, VAD): paused, Felix does not want to add yet
- Victoria framework: whether Victoria calls only buyers who inquired, or also firms' existing customer lists
- Document size limit finalized (10 to 30MB discussed; tier rule to be confirmed)

### Legal consultant

- Whether a buyer needs an existing enquiry before requesting a consultant
- Consultant fee: amount, and whether charged at click or at closing
- Counsel review: RPC fee-sharing rules, licensing for 10% fee, NDPA basis for scoring and owner data
- Whether firm profile is visible to buyers
- Whether firm chooses which lawyers agents can pick, or any approved lawyer
- Owner consent to share buyer-owner conversation history at listing
- Whether buyer checkbox also covers sharing
- Fee line in consent template (parked until fee decision)
- Dual commissions on closing (CEO proposal, under review)
- Consultant directory and Get a Consultant routing on marketing site (launch December 1, 2026)
- Legal consultant platform role (leaning toward new role, not agent subRole or admin permission)