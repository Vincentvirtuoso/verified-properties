# AI Calling Plans Page: Plan

Status: draft for approval. No code written yet.
Scope: the AI plans page as it exists today (`AIPlans` component), rebuilt as a sales page. `/ai-plans/manage` is out of scope for this plan.

## 1. Goal

Sell AI calling as an outcome, not as a price. A buyer should understand what the agent does for their listings, see the setup flow working on their own data, and see why Growth or Business is the right tier before they pay.

Revenue is the primary metric. Upgrade paths and the Growth recommendation are the main levers.

## 2. Audience

- Company owners and billing admins who are verified, or about to be
- Agents who have submitted CAC and can now buy AI calling without Pro
- Both arrive with an existing listing in most cases, which is the main selling asset

## 3. Page structure

1. **Outcome headline.** One sentence and a subline. Example: "Every enquiry on your listings gets a call, while you're busy." Copy must only claim what is live at launch (see section 7).
2. **Setup flow.** Five steps shown as cards with a live preview on each:
   - Connect listings: shows the buyer's own live listings, with a count
   - Set the agent: name, role, company, and an intro preview built from the template
   - Teach it: FAQs on every tier. Documents are shown as a Growth and Business step
   - Test it: a hard-coded simulation of sample seeker questions, answered from the buyer's own listing data (no model call)
   - Go live: the call is connected to Send Enquiry
3. **Locked-step cards.** Where a step needs a higher tier (live voice test, documents, custom intro, multiple numbers), show a card explaining what that tier unlocks and a short example. Not a disabled button.
4. **Tier comparison.** Starter, Growth, Business side by side. Growth carries a "Recommended" badge. Only decided features appear as included (section 5).
5. **Upgrade path.** For a current subscriber, a clear upgrade action on the next tier. Upgrades are immediate with prorated billing. Downgrades apply at period end and are blocked if the account has more active numbers than the lower tier allows.
6. **Trial and terms.** The 7-day chat trial, the ₦50 card check refunded when the trial starts, the 50-reply trial cap, and automatic billing after the trial.
7. **Trust footer.** Paystack processing, cancel anytime (access continues to the period end), and the account link.

## 4. Setup flow detail

Each step has a preview tied to the buyer's own data, which is the main sales moment.

- **Listings:** count of live listings in the AI's scope. Scope follows the decided rule: the company if the listing belongs to one, otherwise the posting individual. Agents see their company's live listings.
- **Agent setup:** name and role fields, a company name, and the locked AI disclosure line. Preview: "Hello, I'm Ana, the sales manager, calling on behalf of ACME Developers." Custom templates are shown as Growth and Business only.
- **FAQ training:** a sample question and answer from one of the buyer's listings, so they see the agent answer from real data.
- **Documents:** Growth and Business only. Starter sees a locked card. Uploads go to admin review before the AI uses them, and the page says so.
- **Test:** a non-interactive simulation. The page shows 3 to 5 common seeker questions (price, rooms, location, viewing, availability), each with a prepared answer built from the buyer's listing fields, the same fields the live agent reads. The intro is shown with the buyer's name, role and company. The page states clearly that this is a preview and that live answers come from the trial or the subscribed agent. Nothing calls the model, so there is no usage cap.
- **Go live:** shows the enquiry flow (Send Enquiry triggers a call on submit) and what the seeker sees.

## 5. Tier comparison content

Only decided items. Prices unchanged.

| | Starter | Growth | Business |
|---|---|---|---|
| Price | ₦100,000/month | ₦200,000/month | ₦400,000/month |
| Call minutes a month | 300 | 1,000 | 2,500 |
| Calls at the same time | 5 | 10 | 10 |
| Phone numbers | 1 | 1 | 3 |
| FAQ training | Yes | Yes | Yes |
| Document training | No | Yes | Yes |
| Custom intro templates | No (default) | Yes | Yes |
| Sales-style conversation | No (neutral) | Yes | Yes |
| AI chat | Included | Included | Included |

Draft features (not decided, shown only as "coming" or left out until confirmed): persuasion playbook and objection library, tone settings, the seven-stage transaction journey with per-property IDs, lead temperature, basic dashboard, full sales dashboard, multiple named agents, follow-up triggers (after consent design), outcome tracking.

Open: whether Starter gets the sales style. The current table says No, matching the decided rule, but the open decisions list still has it open.

## 6. Copy rules

- Headline claims describe the product as it will be. Dialling buyers' phones comes with telephony. Until then, the phone step is marked "coming soon" with a clear status, and the page does not claim live phone calls work today.
- Minutes, calls at the same time, and numbers are stated exactly as the tier module defines them.
- The AI discloses that it is a virtual assistant. Copy must not say or imply the AI is a human agent.
- No "guaranteed" or conversion-rate claims until there is data.
- Consultant features are not sold on this page.

## 7. Open decisions

1. **Starter "see it works" demo.** DECIDED: hard-coded simulation on every tier, built from listing data, no model call, no cap. Live chat stays with the trial (50 replies).
2. **Growth badge.** DECIDED: "Recommended".
3. **Starter sales style.** Yes or no.
4. **Phone claim.** DECIDED: phone dialling shown as coming soon with telephony; no claim it works today.
5. **Draft features.** Show as "coming", or omit until decided.
6. **Trial length and card-check wording.** Current copy is from the existing page; confirm it stays.

## 8. Technical notes

- Move PLANS and the limits into the shared tier module, so this page, billing, and start-enquiry-call read one source. Currently the component has its own hardcoded copy of the limits.
- Keep the existing data loads: `ai_subscriptions` row, `isLive`, verification gate, `canManage`.
- The existing `ai-subscribe`, `ai-cancel`, and polling for payment confirmation stay as they are. Upgrade needs a new `ai-change-plan` path (or an extension of `ai-subscribe`), decided with the billing owner.
- Simulation answers are generated from the same listing fields the live agent reads, using the same listing query and scope as AI calls, so the preview matches what the agent would say.
- No model call and no new paid services for the preview. Only the trial chat uses the model.

## 9. Next steps once approved

1. Lock the open decisions in section 7.
2. Move tier data into the shared module.
3. Build the page in sections: headline and tier comparison first, then the setup flow with previews, then upgrade and terms.
4. Test with a verified company account and an agent account.
5. Plan `/ai-plans/manage` separately.