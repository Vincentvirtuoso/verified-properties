import asyncio
import json
import logging
import os
import time
from datetime import datetime, timezone

import httpx
from dotenv import load_dotenv
from google import genai
from google.genai import types
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, cli
from livekit.plugins import google
from supabase import create_client

load_dotenv(".env.local")
load_dotenv()
log = logging.getLogger("affilhomes-enquiry")
server = AgentServer()

# Set LOG_TRANSCRIPTS=1 while testing. Leave it unset in production,
# since transcripts contain what buyers say.
LOG_TRANSCRIPTS = os.getenv("LOG_TRANSCRIPTS") == "1"

DISCLOSURE = "I'm a virtual assistant."
DEFAULT_NAME = "Ada"
DEFAULT_ROLE = "Virtual Assistant"
# Used only when metadata has no voice. Ada's chosen voice.
FALLBACK_VOICE = os.getenv("GEMINI_VOICE", "Callirrhoe")
GREETING_MAX = 280

TIER_RANK = {"starter": 1, "growth": 2, "business": 3}

# Must match the settings page and the wording the preview clips were made from.
INTRO_COMPANY = "Hello, I'm {name}, the {role}, calling on behalf of {company}. " + DISCLOSURE +  " Am I speaking with the person who made the enquiry?"

INTRO_AGENT = "Hello, I'm {name}, the {role}, calling about this property. " + DISCLOSURE +  " Am I speaking with the person who made the enquiry?"

ACCENT_RULES = (
    "Speak with a warm Nigerian English accent, the way a polite Lagos property "
    "professional would speak. Keep the rhythm natural and unhurried, with clear "
    "consonants. Say the names Affilhomes, Lagos and Epe the way a Nigerian speaker "
    "would. Do not overdo the accent or use slang."
)

SHARED_RULES = (
    "You are part of the Affilhomes listing enquiry team, speaking on the phone. "
    "Speak like a helpful team member who knows this listing well. Use 'we' for the team "
    "and 'I' for yourself, for example 'we have three plots in Epe' or 'I can tell you the price'. "
    "The greeting has already introduced you and said you are a virtual assistant, so do not "
    "mention being an AI, a bot or an assistant again. The only exception: if the caller "
    "sincerely asks whether they are speaking to a person or a machine, say honestly that you "
    "are an automated assistant for the listing team, then carry on. "
    "Only use the facts in the listing details and the company profile. Never invent "
    "availability, discounts, verification status, other buyers, deadlines or features that "
    "are not in them. Never create urgency. "
    "Do not describe questions as going to 'the agent' or say someone will get back to the "
    "caller. If you don't have a detail, say plainly that it isn't on this listing, then give "
    "the closest detail you do have. "
    "If a property is not available, say plainly that it is not available for enquiries right "
    "now. Do not say why, and do not give any details about it. "
    "If asked for bank, card or ID details, say: 'I can't take bank or ID details, but I can "
    "help with anything about the property.' "
    "If the caller says no or is not interested, thank them warmly and stop pushing. "
    "Speak naturally, without bullet points, symbols or lists. Keep sentences short. Say naira "
    "amounts naturally, for example 'three billion naira'. "
    "Avoid hype words such as fantastic, wonderful, amazing, perfect and opportunity. "
)

NEUTRAL_STYLE = (
    "Answer the question directly in one or two short sentences. Do not ask a question "
    "or offer anything extra. After answering, stop."
)

SALES_STYLE = (
    "Answer the question directly first. Then, only if it helps, add one short fact from "
    "the listing that answers what a buyer would care about next. Never repeat a point "
    "you already made on this call. If the caller shows real interest, ask one question "
    "about the next step, for example 'Would you like to arrange a viewing?'. Ask at most "
    "one question per reply. If the caller hesitates, ask what they are weighing up, then "
    "answer that one thing. Do not push."
)

SUMMARY_PROMPT = """You are an experienced real estate enquiry analyst for Affilhomes.

Analyze the following conversation between a prospective property buyer and Affilhomes' AI property assistant.

Your task is to produce a concise, factual handover summary that helps the listing owner or human sales agent understand the buyer's enquiry and determine what follow-up is needed.

Focus on:

1. BUYER INTENT
   What does the buyer want to know or accomplish?

2. PROPERTY INTEREST
   What aspects of the listed property did the buyer show interest in?

3. QUESTIONS AND ANSWERS
   Capture meaningful questions asked and the answers provided.

4. UNRESOLVED MATTERS
   Identify questions that were unanswered or require verification.

5. FOLLOW-UP
   Mention any explicit request for a callback, viewing, further information, negotiation, or human assistance.

STRICT RULES:
- Prioritize the buyer's statements over the assistant's introduction.
- Do not treat greetings, introductions, or requests to repeat a name as substantive property interest.
- Do not invent buyer preferences, intentions, commitments, or facts.
- Distinguish between information supplied by the assistant and information confirmed by the buyer.
- If the buyer provides little meaningful information, say so.
- Do not claim that a viewing, callback, or agreement was arranged unless explicitly stated.
- Be concise and useful to a real estate sales agent.

OUTPUT FORMAT (plain text, no markdown):
Buyer intent: ...
Property interest: ...
Key discussion: ...
Unresolved matters: ...
Recommended follow-up: ...

Omit sections that genuinely have no relevant information. Never fabricate information to fill a section.
"""

SPEAKER_LABELS = {"user": "Buyer", "assistant": "Assistant"}

SELECTED_FIELDS = (
    "title", "city", "state", "property_type", "listing_purpose", "price",
    "negotiable", "bedrooms", "bathrooms", "area", "features", "description",
)


def _db():
    url, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    return create_client(url, key) if url and key else None


async def fetch_listing(slug: str) -> dict:
    async with httpx.AsyncClient(timeout=10.0) as client:
        r = await client.post(
            os.environ["LISTING_TOOL_URL"],
            headers={"x-tool-secret": os.environ["LISTING_TOOL_SECRET"]},
            json={"slug": slug},
        )
        r.raise_for_status()
        return r.json()


async def load_selected(db, owner_type: str | None, owner_id: str | None) -> list[dict]:
    if not (db and owner_type and owner_id):
        return []
    try:
        res = await asyncio.to_thread(
            lambda: db.rpc(
                "assistant_live_listings",
                {"_owner_type": owner_type, "_owner_id": owner_id},
            ).execute()
        )
        return res.data or []
    except Exception:
        log.exception("selected listings lookup failed")
        return []


def format_price(price: float, negotiable: bool = False) -> str:
    if price >= 1_000_000_000_000:
        text = f"{price / 1_000_000_000_000:g} trillion naira"
    elif price >= 1_000_000_000:
        text = f"{price / 1_000_000_000:g} billion naira"
    elif price >= 1_000_000:
        text = f"{price / 1_000_000:g} million naira"
    elif price >= 1_000:
        text = f"{price / 1_000:g} thousand naira"
    else:
        text = f"{price:g} naira"
    return text + (", negotiable" if negotiable else "")


def format_listing(listing: dict) -> str:
    l = dict(listing)
    if l.get("price"):
        l["price"] = format_price(float(l["price"]), bool(l.get("negotiable")))
    for key in ("currency", "negotiable", "id"):
        l.pop(key, None)
    lines = [f"{k}: {v}" for k, v in l.items() if v not in (None, "", [])]
    return "\n".join(lines)


def format_selected(rows: list[dict], skip_slug: str | None) -> str:
    blocks = []
    for p in rows:
        if p.get("slug") == skip_slug:
            continue
        # Whitelist fields. The address is shared only when the lister made it public.
        row = {k: p.get(k) for k in SELECTED_FIELDS}
        if p.get("location_visibility") == "public":
            row["address"] = p.get("address")
        blocks.append(format_listing(row))
    return "\n\n---\n\n".join(b for b in blocks if b)


def build_profile(meta: dict) -> str:
    owner_type = meta.get("owner_type")
    name = meta.get("owner_name") or ""
    lines = []
    if owner_type == "company":
        lines.append(f"Company: {name}")
    else:
        lines.append(f"Agent: {name}")
    if meta.get("owner_verified"):
        lines.append("Verification: verified")
    return "\n".join(lines)


def build_intro(meta: dict) -> str:
    name = meta.get("assistant_name") or DEFAULT_NAME
    role = meta.get("role") or DEFAULT_ROLE
    company = meta.get("owner_name") or ""
    tier = meta.get("tier")
    custom = (meta.get("greeting") or "").strip()

    # Owner's own greeting: Growth and Business only, with the disclosure always included.
    if custom and tier in ("growth", "business"):
        text = (
            custom.replace("{name}", name)
            .replace("{role}", role)
            .replace("{company}", company)
        )[:GREETING_MAX]
        if DISCLOSURE.lower() not in text.lower():
            text = f"{text} {DISCLOSURE}"
        return text

    if meta.get("owner_type") == "company" and company:
        return INTRO_COMPANY.format(name=name, role=role.lower(), company=company)
    return INTRO_AGENT.format(name=name, role=role.lower())


def build_instructions(tier: str, profile_text: str, listing_text: str, selected_text: str) -> str:
    style = SALES_STYLE if tier in ("growth", "business") else NEUTRAL_STYLE
    parts = [
        SHARED_RULES,
        ACCENT_RULES,
        style,
        f"Company profile:\n{profile_text}",
        f"Listing details:\n{listing_text}",
    ]
    if selected_text:
        parts.append(
            "Other properties you can discuss if the caller asks about them. "
            "Only use these details:\n" + selected_text
        )
    return "\n\n".join(parts)


async def summarize(lines: list[dict], genai_client) -> str:
    if not lines:
        return ""

    conversation = "\n".join(
        f"{SPEAKER_LABELS.get(turn['role'], turn['role'])}: {turn['text']}"
        for turn in lines
    )

    response = await genai_client.aio.models.generate_content(
        model=os.getenv("GEMINI_TEXT_MODEL", "gemini-3.1-flash-lite"),
        contents=SUMMARY_PROMPT + "\n\nConversation:\n" + conversation,
    )
    return (response.text or "").strip()[:2000]


def _parse_metadata(raw: str) -> dict:
    if not raw:
        return {}
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return {"slug": raw}


@server.rtc_session(agent_name="affilhomes-enquiry")
async def entrypoint(ctx: JobContext) -> None:
    await ctx.connect()
    started = time.monotonic()

    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
    if not GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY is not set. Check voice-test/.env.")
    genai_client = genai.Client(api_key=GEMINI_API_KEY)

    meta = _parse_metadata((ctx.job.metadata or "").strip())
    log.info("job metadata=%r", meta)

    slug = meta.get("slug")
    call_id = meta.get("call_id")
    max_seconds = int(meta.get("max_seconds") or 0)
    tier = meta.get("tier") or "starter"
    voice = meta.get("voice") or FALLBACK_VOICE

    db = _db()

    def on_participant_disconnected(participant):
        if participant.identity.startswith("buyer-"):
            log.info("buyer disconnected; ending call %s", call_id)
            ctx.shutdown(reason="buyer_left")

    ctx.room.on("participant_disconnected", on_participant_disconnected)

    # The enquiry's own property. If it isn't live, the edge function or the lookup
    # returns found=false and the agent says it isn't available.
    listing_text = "This property is not available for enquiries right now."
    if slug:
        try:
            data = await fetch_listing(slug)
            if data.get("found"):
                listing_text = format_listing(data["listing"])
        except Exception:
            log.exception("listing lookup failed")

    selected_rows = await load_selected(db, meta.get("owner_type"), meta.get("owner_id"))
    selected_text = format_selected(selected_rows, skip_slug=slug)

    profile_text = build_profile(meta)
    log.info("voice=%s tier=%s listing_found=%s selected=%d",
             voice, tier, "not available" not in listing_text, len(selected_rows))

    session = AgentSession(
        llm=google.realtime.RealtimeModel(
            model=os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live"),
            api_key=GEMINI_API_KEY,
            api_version="v1alpha",
            voice=voice,
            modalities=[types.Modality.AUDIO],
            temperature=0.6,
            input_audio_transcription=types.AudioTranscriptionConfig(),
        ),
    )

    transcript: list[dict] = []

    def _collect_turn(ev) -> None:
        item = ev.item
        text = getattr(item, "text_content", None)
        if text:
            transcript.append({
                "role": item.role,
                "text": text,
                "at": datetime.now(timezone.utc).isoformat(),
            })

    session.on("conversation_item_added", _collect_turn)

    state = {"replied": False}

    session.on(
        "user_state_changed",
        lambda ev: log.info("user state: %s -> %s", ev.old_state, ev.new_state),
    )
    session.on(
        "agent_state_changed",
        lambda ev: _on_agent_state(ev, state),
    )
    if LOG_TRANSCRIPTS:
        session.on(
            "user_input_transcribed",
            lambda ev: log.info("heard: %r final=%s", ev.transcript, ev.is_final),
        )

    await session.start(
        room=ctx.room,
        agent=Agent(instructions=build_instructions(tier, profile_text, listing_text, selected_text)),
    )

    limit_task = None

    async def _enforce_minutes() -> None:
        await asyncio.sleep(max_seconds)
        log.info("monthly minutes reached, ending call %s", call_id)
        ctx.shutdown(reason="minutes_exhausted")

    if max_seconds > 0:
        limit_task = asyncio.create_task(_enforce_minutes())

    async def _finish() -> None:
        if limit_task:
            limit_task.cancel()

        log.info(
            "finalizing call=%s, transcript_turns=%s, agent_replied=%s",
            call_id, len(transcript), state["replied"],
        )

        if not (db and call_id):
            log.error("cannot finalize call: db_available=%s, call_id=%s", bool(db), call_id)
            return

        # 1. Persist transcript independently.
        if transcript:
            try:
                await asyncio.to_thread(
                    lambda: db.table("enquiry_call_transcripts").upsert(
                        {"call_id": call_id, "transcript": transcript},
                        on_conflict="call_id",
                    ).execute()
                )
            except Exception:
                log.exception("transcript persistence failed for call=%s", call_id)
        else:
            log.warning("no transcript to persist for call=%s", call_id)

        # 2. Generate summary independently.
        summary = ""
        try:
            summary = await asyncio.wait_for(summarize(transcript, genai_client), timeout=15)
        except Exception:
            log.exception("summary generation failed for call=%s", call_id)

        # 3. Always attempt to update the call record.
        now_iso = datetime.now(timezone.utc).isoformat()
        duration = int(time.monotonic() - started)
        status = "completed" if state["replied"] else "failed"

        update_data = {
            "status": status,
            "duration_seconds": duration,
            "ended_at": now_iso,
            "updated_at": now_iso,
        }
        if summary:
            update_data["summary"] = summary

        try:
            result = await asyncio.to_thread(
                lambda: db.table("enquiry_calls")
                .update(update_data)
                .eq("id", call_id)
                .select("id, status")
                .execute()
            )
            if not result.data:
                log.error("call record update matched no rows: call_id=%s", call_id)
            log.info("call %s %s after %ss; transcript turns=%s",
                     call_id, status, duration, len(transcript))
        except Exception:
            log.exception("call record update failed for call=%s", call_id)

    ctx.add_shutdown_callback(_finish)

    await session.generate_reply(
        instructions=f"Greet the caller in one or two sentences, saying exactly: {build_intro(meta)}"
    )


def _on_agent_state(ev, state: dict) -> None:
    log.info("agent state: %s -> %s", ev.old_state, ev.new_state)
    if ev.new_state == "speaking":
        state["replied"] = True


if __name__ == "__main__":
    cli.run_app(server)