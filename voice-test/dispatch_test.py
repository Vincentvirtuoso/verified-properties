import asyncio
import json
from dotenv import load_dotenv
from livekit import api

load_dotenv()

ROOM = "test-room-3"  # new name each test, so it doesn't reuse an old room

META = {
    "slug": "3-plots-of-land-in-lagos-4y5ch0-009618ce",
    "tier": "growth",
    "agent_name": "Ana",
    "agent_role": "Sales manager",
    "company_name": "ACME Developers",
    "max_seconds": 0,
}

async def main():
    lkapi = api.LiveKitAPI()
    dispatch = await lkapi.agent_dispatch.create_dispatch(
        api.CreateAgentDispatchRequest(
            agent_name="affilhomes-enquiry",
            room=ROOM,
            metadata=json.dumps(META),
        )
    )
    print("dispatched:", dispatch.id, "room:", ROOM)
    await lkapi.aclose()

asyncio.run(main())