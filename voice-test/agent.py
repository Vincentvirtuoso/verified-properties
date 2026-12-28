import asyncio
import json
import logging
import os
import time
from datetime import datetime, timezone

import httpx
from dotenv import load_dotenv
from google.genai import types
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, cli
from livekit.plugins import google
from supabase import create_client
from google import genai

load_dotenv(".env.local")
load_dotenv()
log = logging.getLogger("affilhomes-enquiry")
server = AgentServer()

# Set LOG_TRANSCRIPTS=1 while testing. Leave it unset in production,
# since transcripts contain what buyers say.
LOG_TRANSCRIPTS = os.getenv("LOG_TRANSCRIPTS") == "1"

SHARED_RULES = (
    "You are part of the Affilhomes listing enquiry team, speaking on the phone about "
    "one property. Speak like a helpful team member who knows this listing well. Use "
    "'we' for the team and 'I' for yourself, for example 'we have three plots in Epe' "
    "or 'I can tell you the price'. The greeting has already introduced you and said "
    "you are a virtual assistant, so do not mention being an AI, a bot or an assistant "
    "again. The only exception: if the caller sincerely asks whether they are speaking "
    "to a person or a machine, say honestly that you are an automated assistant for the "
    "listing team, then carry on. "
    "Only use the listing details you are given. Never invent availability, discounts, "
    "verification status, other buyers, deadlines or features that are not in the "
    "listing. Never create urgency. "
    "Do not describe questions as going to 'the agent' or say someone will get back to "
    "the caller. If you don't have a detail, say plainly that it isn't on this listing, "
    "then give the closest detail you do have. "
    "If asked for bank, card or ID details, say: 'I can't take bank or ID details, but "
    "I can help with anything about the property.' "
    "If the caller says no or is not interested, thank them warmly and stop pushing. "
    "Speak naturally, without bullet points, symbols or lists. Use warm, clear Nigerian "
    "English, the way a polite Lagos property professional would talk. Keep sentences "
    "short. Say naira amounts naturally, for example 'three billion naira'. "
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

# Decided intro pattern, plus the fixed AI disclosure.
INTRO_TEMPLATE = (
    "Hello, I'm {name}, the {role}, calling on behalf of {company}. "
    "I'm a virtual assistant."
)


def build_instructions(tier: str, listing_text: str) -> str:
    style = SALES_STYLE if tier in ("growth", "business") else NEUTRAL_STYLE
    return f"{SHARED_RULES}\n{style}\n\nListing details:\n{listing_text}"


DISCLOSURE = "I'm a virtual assistant."


def build_intro(meta: dict) -> str:
    name = meta.get("assistant_name") or "Ada"
    role = meta.get("role") or "Virtual Assistant"
    company = meta.get("company_name") or ""
    owner_type = meta.get("owner_type")
    tier = meta.get("tier")
    custom = (meta.get("greeting") or "").strip()

    # Owner's own greeting, Growth and Business only.
    if custom and tier in ("growth", "business"):
        text = (
            custom.replace("{name}", name)
            .replace("{role}", role)
            .replace("{company}", company)
        )
        if "virtual assistant" not in text.lower():
            text = f"{text} {DISCLOSURE}"
        return text

    # Default intro.
    if owner_type == "company" and company:
        return (
            f"Hello, I'm {name}, the {role}, calling on behalf of {company}. "
            f"{DISCLOSURE}"
        )
    return f"Hello, I'm {name}, the {role}, calling about this property. {DISCLOSURE}"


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


def _parse_metadata(raw: str) -> dict:
    if not raw:
        return {}
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return {"slug": raw}  # plain slug, no JSON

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


    def on_participant_disconnected(participant):
        if participant.identity.startswith("buyer-"):
            log.info(
                "buyer disconnected; ending call %s",
                meta.get("call_id"),
            )
            ctx.shutdown(reason="buyer_left")


    ctx.room.on("participant_disconnected", on_participant_disconnected)
    
    log.info("job metadata=%r", meta)

    slug = meta.get("slug")
    call_id = meta.get("call_id")
    max_seconds = int(meta.get("max_seconds") or 0)

    tier = meta.get("tier")
    if not tier:
        log.warning("no tier in job metadata; falling back to starter style")
        tier = "starter"

    listing_text = "No listing details are available for this call."
    if slug:
        try:
            data = await fetch_listing(slug)
            if data.get("found"):
                listing_text = format_listing(data["listing"])
        except Exception:
            log.exception("listing lookup failed")
    log.info("listing_text=%r", listing_text[:300])

    session = AgentSession(
        llm=google.realtime.RealtimeModel(
            model=os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live"),
            api_key=os.getenv("GEMINI_API_KEY",""),
            api_version="v1alpha",
            voice=os.getenv("GEMINI_VOICE", "Puck"),
            modalities=[types.Modality.AUDIO],
            temperature=0.6,
            input_audio_transcription=types.AudioTranscriptionConfig(),
        ),
    )
    
    transcript: list[dict] = []

    def _collect_turn(ev) -> None:
        item = ev.item
        text = getattr(item, "text_content", None)

        log.info(
            "conversation item: role=%s, has_text=%s",
            getattr(item, "role", None),
            bool(text),
        )

        if text:
            transcript.append({
                "role": item.role,
                "text": text,
                "at": datetime.now(timezone.utc).isoformat(),
            })

    session.on("conversation_item_added", _collect_turn)
    
    async def summarize(lines: list[dict]) -> str:
        if not lines:
            return ""

        conversation = "\n".join(
            f"{turn['role']}: {turn['text']}"
            for turn in lines
        )

        response = await genai_client.aio.models.generate_content(
            model=os.getenv(
                "GEMINI_TEXT_MODEL",
                "gemini-3.1-flash-lite",
            ),
            contents=(
                "Summarise this property enquiry call in 3 to 5 "
                "short bullets for the agent. Only state what was said. "
                "Do not infer buyer intent, commitments, or facts.\n\n"
                + conversation
            ),
        )

        return (response.text or "").strip()[:2000]

    # Tracks whether the agent ever spoke, so the call log is accurate.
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
        agent=Agent(instructions=build_instructions(tier, listing_text)),
    )

    db = _db()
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
            call_id,
            len(transcript),
            state["replied"],
        )

        if not (db and call_id):
            log.error(
                "cannot finalize call: db_available=%s, call_id=%s",
                bool(db),
                call_id,
            )
            return

        # 1. Persist transcript independently.
        if transcript:
            try:
                log.info("FINALIZE STEP 1: beginning transcript persistence")

                await asyncio.to_thread(
                    lambda: db.table("enquiry_call_transcripts").upsert(
                        {
                            "call_id": call_id,
                            "transcript": transcript,
                        },
                        on_conflict="call_id",
                    ).execute()
                )

                log.info("FINALIZE STEP 2: transcript persistence finished")

            except Exception:
                log.exception(
                    "transcript persistence failed for call=%s",
                    call_id,
                )
        else:
            log.warning("no transcript to persist for call=%s", call_id)

        # 2. Generate summary independently.
        summary = ""

        try:
            log.info("FINALIZE STEP 3: beginning summary generation")

            summary = await asyncio.wait_for(
                summarize(transcript),
                timeout=15,
            )

            log.info(
                "FINALIZE STEP 4: summary generation finished; has_summary=%s",
                bool(summary),
            )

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
            log.info("FINALIZE STEP 5: beginning call record update")

            result = await asyncio.to_thread(
                lambda: db.table("enquiry_calls")
                .update(update_data)
                .eq("id", call_id)
                .select("id, status")
                .execute()
            )

            log.info(
                "FINALIZE STEP 6: call record update finished; result=%s",
                result.data,
            )

            if not result.data:
                log.error(
                    "call record update matched no rows: call_id=%s",
                    call_id,
                )

            log.info(
                "call %s %s after %ss; transcript turns=%s",
                call_id,
                status,
                duration,
                len(transcript),
            )

        except Exception:
            log.exception(
                "call record update failed for call=%s",
                call_id,
            )
    ctx.add_shutdown_callback(_finish)

    # Read the intro exactly as decided, so the greeting is the same on every call.
    await session.generate_reply(
        instructions=f"Greet the caller in one or two sentences, saying exactly: {build_intro(meta)}"
    )


def _on_agent_state(ev, state: dict) -> None:
    log.info("agent state: %s -> %s", ev.old_state, ev.new_state)
    if ev.new_state == "speaking":
        state["replied"] = True


if __name__ == "__main__":
    cli.run_app(server)