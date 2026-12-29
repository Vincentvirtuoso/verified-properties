# voice_audition_live.py
import asyncio
import os
import wave
from pathlib import Path

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv(".env.local")
load_dotenv()

API_KEY = os.getenv("GEMINI_API_KEY")
LIVE_MODEL = os.getenv("GEMINI_LIVE_MODEL", "gemini-3.8-live")

OUT_DIR = Path("previews")
OUT_DIR.mkdir(exist_ok=True)

COMPANY = "Affilhomes"
ROLE = "Sales Manager"

# Chosen name and voice pairs.
ASSISTANTS = {
    "Ada": "Callirrhoe",
    "Victoria": "Zephyr",
    "Amaka": "Gacrux",
    "Chioma": "Vindemiatrix",
    "Zainab": "Kore",
    "Emeka": "Algenib",
    "Chidi": "Enceladus",
    "Musa": "Iapetus",
}

INTRO = (
    "Hello, I'm {name}, the {role}, calling on behalf of {company} about your enquiry. "
    "I'm a virtual assistant. "
    "Am I speaking with the person who made the enquiry?"
)

ACCENT_RULES = (
    "Speak with a warm Nigerian English accent, the way a polite Lagos property "
    "professional would speak. Keep the rhythm natural and unhurried, with clear "
    "consonants. Say the names Affilhomes, Lagos and Epe the way a Nigerian speaker "
    "would. Do not overdo the accent or use slang."
)

# Live audio output is 16-bit mono PCM at 24 kHz.
SAMPLE_RATE = 24000


def save_wav(path: Path, pcm: bytes) -> None:
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm)


async def capture(client: genai.Client, text: str, voice: str) -> bytes:
    config = types.LiveConnectConfig(
        response_modalities=[types.Modality.AUDIO],
        system_instruction=ACCENT_RULES,
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=voice)
            )
        ),
    )
    pcm = bytearray()
    async with client.aio.live.connect(model=LIVE_MODEL, config=config) as session:
        await session.send_client_content(
            turns=types.Content(
                role="user",
                parts=[types.Part(text=f"Say exactly the following, with nothing added: {text}")],
            ),
            turn_complete=True,
        )
        async for msg in session.receive():
            sc = msg.server_content
            if sc is None:
                continue
            if sc.model_turn:
                for part in sc.model_turn.parts:
                    if part.inline_data and part.inline_data.data:
                        pcm.extend(part.inline_data.data)
            if sc.turn_complete:
                break
    return bytes(pcm)


async def main() -> None:
    if not API_KEY:
        raise RuntimeError("GEMINI_API_KEY is not set.")
    client = genai.Client(api_key=API_KEY, http_options={"api_version": "v1alpha"})

    for name, voice in ASSISTANTS.items():
        text = INTRO.format(name=name, role=ROLE, company=COMPANY)
        out = OUT_DIR / f"{name}_{voice}.wav"
        try:
            pcm = await capture(client, text, voice)
            if not pcm:
                print(f"empty {name} / {voice}")
                continue
            save_wav(out, pcm)
            print(f"ok    {out}")
        except Exception as exc:
            print(f"fail  {name} / {voice}: {exc}")


if __name__ == "__main__":
    asyncio.run(main())