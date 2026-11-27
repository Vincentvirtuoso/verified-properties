import { createClient } from "npm:@supabase/supabase-js@2";
import { AccessToken } from "npm:livekit-server-sdk@2";
import { RoomAgentDispatch, RoomConfiguration } from "npm:@livekit/protocol";
import { AI_TIERS, callsAllowed, type TierKey } from "../_shared/ai-tiers.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS")
    return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  // Off switch: with anything other than "browser", calls stay pending.
  if (Deno.env.get("AI_CALL_CHANNEL") !== "browser") {
    return json({ error: "calls_disabled" }, 403);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "unauthorized" }, 401);

  let enquiryId: string | undefined;
  try {
    ({ enquiryId } = await req.json());
  } catch {
    /* handled below */
  }
  if (!enquiryId || !/^[0-9a-f-]{36}$/i.test(enquiryId)) {
    return json({ error: "bad_request" }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authHeader } },
  });
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const {
    data: { user },
  } = await asUser.auth.getUser();
  if (!user) return json({ error: "unauthorized" }, 401);

  // Only the buyer on this enquiry may start the call.
  const { data: inquiry } = await asUser
    .from("inquiries")
    .select("id, listing_id, viewer_id")
    .eq("id", enquiryId)
    .maybeSingle();
  if (!inquiry || inquiry.viewer_id !== user.id) {
    return json({ error: "not_found" }, 404);
  }

  // The slug and owner come from the database, never from the request.
  const { data: listing } = await admin
    .from("properties")
    .select("slug, owner_type, owner_id")
    .eq("id", inquiry.listing_id)
    .maybeSingle();
  if (!listing?.slug) return json({ error: "listing_unavailable" }, 409);
  if (!listing.owner_id || !listing.owner_type) {
    return json({ error: "calls_not_included" }, 403);
  }

  const nowIso = new Date().toISOString();

  // Expire calls that never finished (worker crash, closed tab).
  await admin
    .from("enquiry_calls")
    .update({ status: "failed", updated_at: nowIso })
    .eq("inquiry_id", enquiryId)
    .eq("status", "in_progress")
    .lt("started_at", new Date(Date.now() - 10 * 60_000).toISOString());

  // Refuse enquiries that were skipped, or that already have a call running.
  const { data: skipped } = await admin
    .from("enquiry_calls")
    .select("skip_reason")
    .eq("inquiry_id", enquiryId)
    .eq("status", "skipped")
    .maybeSingle();
  if (skipped) {
    return json(
      {
        error: "not_available",
        status: "skipped",
        skip_reason: skipped.skip_reason ?? null,
      },
      409,
    );
  }

  const { count: openHere } = await admin
    .from("enquiry_calls")
    .select("id", { count: "exact", head: true })
    .eq("inquiry_id", enquiryId)
    .eq("status", "in_progress");
  if ((openHere ?? 0) > 0) {
    return json(
      { error: "not_available", status: "in_progress", skip_reason: null },
      409,
    );
  }

  // The owner's plan sets the limits.
  const owner = { owner_type: listing.owner_type, owner_id: listing.owner_id };
  const { data: sub } = await admin
    .from("ai_subscriptions")
    .select("tier, status, current_period_end, grace_until")
    .eq("owner_type", owner.owner_type)
    .eq("owner_id", owner.owner_id)
    .maybeSingle();

  const plan =
    sub && Object.hasOwn(AI_TIERS, sub.tier)
      ? AI_TIERS[sub.tier as TierKey]
      : null;
  if (!plan || !sub?.current_period_end || !callsAllowed(sub)) {
    return json({ error: "calls_not_included" }, 403);
  }

  // Minutes used in the current billing period, from completed calls.
  const periodEnd = new Date(sub.current_period_end);
  const periodStart = new Date(periodEnd);
  periodStart.setMonth(periodStart.getMonth() - 1);

  const { data: done } = await admin
    .from("enquiry_calls")
    .select("duration_seconds")
    .eq("owner_type", owner.owner_type)
    .eq("owner_id", owner.owner_id)
    .eq("status", "completed")
    .gte("started_at", periodStart.toISOString());

  const usedSeconds = (done ?? []).reduce(
    (sum, r) => sum + (r.duration_seconds ?? 0),
    0,
  );
  const remainingSeconds = plan.minutes * 60 - usedSeconds;
  if (remainingSeconds <= 0) {
    return json({ error: "minutes_exhausted" }, 409);
  }

  // Simultaneous calls across the owner.
  const { count: liveCalls } = await admin
    .from("enquiry_calls")
    .select("id", { count: "exact", head: true })
    .eq("owner_type", owner.owner_type)
    .eq("owner_id", owner.owner_id)
    .eq("status", "in_progress");
  if ((liveCalls ?? 0) >= plan.simultaneous) {
    return json({ error: "busy" }, 409);
  }

  // Claim the first call on the pending row, or insert a new attempt.
  const roomName = `enquiry-${enquiryId}-${crypto.randomUUID()}`;
  const fields = {
    status: "in_progress",
    channel: "browser",
    room_name: roomName,
    started_at: nowIso,
    updated_at: nowIso,
    ...owner,
  };

  const { data: claimedRow } = await admin
    .from("enquiry_calls")
    .update(fields)
    .eq("inquiry_id", enquiryId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  let attemptId = claimedRow?.id;
  if (!attemptId) {
    const { data: inserted, error: insertError } = await admin
      .from("enquiry_calls")
      .insert({ inquiry_id: enquiryId, ...fields })
      .select("id")
      .single();
    if (insertError || !inserted) return json({ error: "start_failed" }, 502);
    attemptId = inserted.id;
  }

  try {
    const lkUrl = Deno.env.get("LIVEKIT_URL")!;
    const at = new AccessToken(
      Deno.env.get("LIVEKIT_API_KEY")!,
      Deno.env.get("LIVEKIT_API_SECRET")!,
      { identity: `buyer-${user.id}`, ttl: "10m" },
    );
    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });
    at.roomConfig = new RoomConfiguration({
      agents: [
        new RoomAgentDispatch({
          agentName: "affilhomes-enquiry",
          metadata: JSON.stringify({
            slug: listing.slug,
            inquiry_id: enquiryId,
            call_id: attemptId,
            max_seconds: remainingSeconds,
          }),
        }),
      ],
    });
    return json({ url: lkUrl, token: await at.toJwt(), room: roomName });
  } catch (e) {
    console.error("start-enquiry-call failed", e);
    // Keep the attempt in the history, marked failed.
    await admin
      .from("enquiry_calls")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("id", attemptId);
    return json({ error: "start_failed" }, 502);
  }
});
