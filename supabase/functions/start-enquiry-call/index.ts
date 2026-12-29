import { createClient } from "npm:@supabase/supabase-js@2";
// import { RoomAgentDispatch, RoomConfiguration } from "npm:@livekit/protocol";
import { AccessToken, AgentDispatchClient } from "npm:livekit-server-sdk@2";
import { AI_TIERS, type Tier, tierRank } from "../_shared/ai-tiers.ts";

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

type BlockReason =
  | "no_subscription"
  | "subscription_inactive"
  | "missing_period_end"
  | "subscription_lapsed";

// Same rules as the init_enquiry_call database check, with a reason for each failure.
function callBlockReason(
  sub: {
    status: string;
    current_period_end: string | null;
    grace_until: string | null;
  } | null,
  now: Date = new Date(),
): BlockReason | null {
  if (!sub) return "no_subscription";
  const periodOk =
    !!sub.current_period_end && new Date(sub.current_period_end) > now;
  const graceOk = !!sub.grace_until && new Date(sub.grace_until) > now;
  if (sub.status === "active" && periodOk) return null;
  if (graceOk) return null;
  if (!sub.current_period_end) return "missing_period_end";
  if (sub.status !== "active") return "subscription_inactive";
  return "subscription_lapsed";
}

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
    .select("slug, owner_type, owner_id, company_id")
    .eq("id", inquiry.listing_id)
    .maybeSingle();
  if (!listing?.slug) return json({ error: "listing_unavailable" }, 409);
  if (!listing.owner_id || !listing.owner_type) {
    console.error("calls blocked: listing has no owner", {
      slug: listing.slug,
    });
    return json(
      { error: "calls_not_included", reason: "listing_owner_missing" },
      403,
    );
  }

  const nowIso = new Date().toISOString();

  const staleBefore = new Date(Date.now() - 10 * 60_000).toISOString();

  const { data: expiredCalls, error: expireError } = await admin
    .from("enquiry_calls")
    .update({
      status: "failed",
      updated_at: nowIso,
      ended_at: nowIso,
    })
    .eq("inquiry_id", enquiryId)
    .eq("status", "in_progress")
    .lt("started_at", staleBefore)
    .select("id, status");

  console.log("Stale call cleanup:", {
    enquiryId,
    staleBefore,
    expiredCalls,
    expireError,
  });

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

  const subOwnerType = listing.company_id ? "company" : "agent";
  const subOwnerId = listing.company_id ?? listing.owner_id;

  const owner = { owner_type: subOwnerType, owner_id: subOwnerId };

  const { data: sub, error: subError } = await admin
    .from("ai_subscriptions")
    .select("tier, status, current_period_end, grace_until")
    .eq("owner_type", owner.owner_type)
    .eq("owner_id", owner.owner_id)
    .maybeSingle();

  if (subError) {
    console.error("subscription lookup failed", subError);
    return json({ error: "start_failed" }, 502);
  }

  const blockReason = callBlockReason(sub);
  if (!sub || blockReason) {
    console.error("calls blocked", {
      reason: blockReason ?? "no_subscription",
      slug: listing.slug,
      owner_type: owner.owner_type,
      owner_id: owner.owner_id,
      sub: sub
        ? {
            tier: sub.tier,
            status: sub.status,
            current_period_end: sub.current_period_end,
            grace_until: sub.grace_until,
          }
        : null,
    });
    return json(
      {
        error: "calls_not_included",
        reason: blockReason ?? "no_subscription",
      },
      403,
    );
  }

  const plan = AI_TIERS[sub.tier as Tier];
  if (!plan) {
    console.error("calls blocked: unknown tier", { tier: sub.tier });
    return json({ error: "calls_not_included", reason: "unknown_tier" }, 403);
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
    (sum: number, r: { duration_seconds: number | null }) =>
      sum + (r.duration_seconds ?? 0),
    0,
  );
  const remainingSeconds = plan.minutesPerMonth * 60 - usedSeconds;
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
  if ((liveCalls ?? 0) >= plan.simultaneousCalls) {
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
    if (insertError || !inserted) {
      console.error("enquiry_calls insert failed", insertError);
      return json({ error: "start_failed" }, 502);
    }
    attemptId = inserted.id;
  }

  try {
    const lkUrl = Deno.env.get("LIVEKIT_URL")!;
    const apiKey = Deno.env.get("LIVEKIT_API_KEY")!;
    const apiSecret = Deno.env.get("LIVEKIT_API_SECRET")!;

    const dispatchClient = new AgentDispatchClient(
      lkUrl.replace(/^wss:/, "https:"),
      apiKey,
      apiSecret,
    );
    // Company name for the intro.
    let companyName: string | null = null;
    if (listing.company_id) {
      const { data: company } = await admin
        .from("companies")
        .select("name")
        .eq("id", listing.company_id)
        .maybeSingle();
      companyName = company?.name ?? null;
    }

    // Assistant name and role, set by the owner in AI calling settings.
    // Owner profile: company or agent name, and whether it's verified.
    let ownerName: string | null = companyName;
    let ownerVerified = false;
    if (listing.company_id) {
      const { data: company } = await admin
        .from("companies")
        .select("name, verification_status")
        .eq("id", listing.company_id)
        .maybeSingle();
      ownerName = company?.name ?? null;
      ownerVerified = company?.verification_status === "verified";
    } else {
      const { data: agent } = await admin
        .from("profiles")
        .select("name")
        .eq("id", listing.owner_id)
        .maybeSingle();
      ownerName = agent?.name ?? null;
      // Agent verification isn't in the profile schema yet, so it stays false.
    }

    // Assistant config, then resolve the name against the plan.
    const { data: assistant } = await admin
      .from("ai_assistant_configs")
      .select("assistant_name, role, greeting")
      .eq("owner_type", owner.owner_type)
      .eq("owner_id", owner.owner_id)
      .maybeSingle();

    const { data: nameRows } = await admin
      .from("assistant_names")
      .select("name, min_tier, voice, sort_order")
      .order("sort_order");

    const planRank = tierRank(sub.tier as Tier);
    const allowedNames = (nameRows ?? []).filter(
      (n: { min_tier: Tier }) => tierRank(n.min_tier) <= planRank,
    );
    const savedName = (nameRows ?? []).find(
      (n: { name: string }) => n.name === assistant?.assistant_name,
    );
    const chosen =
      savedName && allowedNames.includes(savedName)
        ? savedName
        : (allowedNames[0] ?? null);

    await dispatchClient.createDispatch(roomName, "affilhomes-enquiry", {
      metadata: JSON.stringify({
        slug: listing.slug,
        inquiry_id: enquiryId,
        call_id: attemptId,
        max_seconds: remainingSeconds,
        tier: sub.tier,
        owner_type: owner.owner_type,
        owner_id: owner.owner_id,
        owner_name: ownerName,
        owner_verified: ownerVerified,
        company_name: listing.company_id ? ownerName : null,
        assistant_name: chosen?.name ?? null,
        voice: chosen?.voice ?? null,
        role: assistant?.role ?? null,
        greeting: assistant?.greeting ?? null,
      }),
    });

    const at = new AccessToken(apiKey, apiSecret, {
      identity: `buyer-${user.id}`,
      ttl: "10m",
    });
    at.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });

    return json({ url: lkUrl, token: await at.toJwt(), room: roomName });
  } catch (e) {
    console.error("start-enquiry-call failed", e);
    await admin
      .from("enquiry_calls")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("id", attemptId);
    return json({ error: "start_failed" }, 502);
  }
});
