import { createClient } from "npm:@supabase/supabase-js@2";
import { paystack, refund } from "../_shared/paystack.ts";
import {
  admin,
  PERIOD_DAYS,
  PLAN_CODES,
  PRICE_KOBO,
} from "../_shared/subscriptions.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const APP_URL = Deno.env.get("APP_URL")!;
const MIN_CHARGE_KOBO = 100;

const cors = {
  "Access-Control-Allow-Origin": APP_URL,
  "Access-Control-Allow-Headers":
    "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  try {
    return await handle(req);
  } catch (err) {
    console.error("ai-change-plan crashed", err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});

async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const token = req.headers.get("authorization")?.replace("Bearer ", "") ?? "";
  const userDb = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: userData } = await userDb.auth.getUser(token);
  const user = userData?.user;
  if (!user || !user.email) return json({ error: "Please sign in." }, 401);

  const { ownerType, companyId, tier } = await req.json().catch(() => ({}));
  if (!PRICE_KOBO[tier]) {
    return json({ error: "Choose Starter, Growth or Business." }, 400);
  }
  if (ownerType !== "company" && ownerType !== "agent") {
    return json({ error: "Invalid owner." }, 400);
  }
  const ownerId = ownerType === "agent" ? user.id : companyId;
  if (!ownerId) return json({ error: "Missing company." }, 400);

  const { data: allowed } = await userDb.rpc("can_manage_ai_billing", {
    p_owner_type: ownerType,
    p_owner_id: ownerId,
  });
  if (!allowed) {
    return json(
      {
        error: "You don't have permission to manage billing for this company.",
      },
      403,
    );
  }

  const { data: sub } = await admin
    .from("ai_subscriptions")
    .select(
      "tier, status, current_period_end, paystack_subscription_code, paystack_email_token, paystack_authorization_code",
    )
    .eq("owner_type", ownerType)
    .eq("owner_id", ownerId)
    .maybeSingle();

  if (!sub || sub.status !== "active") {
    return json(
      { error: "Only an active paid plan can be upgraded from here." },
      409,
    );
  }
  if (!sub.paystack_subscription_code || !sub.paystack_authorization_code) {
    return json({ error: "No billing subscription found for this plan." }, 409);
  }

  const now = Date.now();
  const periodEnd = new Date(sub.current_period_end).getTime();
  if (!(periodEnd > now)) {
    return json(
      { error: "Your plan period has ended. Renew before upgrading." },
      409,
    );
  }

  const currentPrice = PRICE_KOBO[sub.tier];
  const newPrice = PRICE_KOBO[tier];
  if (tier === sub.tier || newPrice <= currentPrice) {
    return json(
      { error: "Choose a higher plan. Downgrades take effect at renewal." },
      400,
    );
  }

  // Unused share of the current period, paid at the price difference.
  const remaining = Math.min(1, (periodEnd - now) / (PERIOD_DAYS * 86_400_000));
  const proratedKobo = Math.round((newPrice - currentPrice) * remaining);

  // 1. Charge the difference first. If this fails, nothing else changes.
  let chargeRef: string | null = null;
  if (proratedKobo > 0) {
    chargeRef = `upg_${crypto.randomUUID()}`;
    const charge = await paystack("/transaction/charge_authorization", {
      authorization_code: sub.paystack_authorization_code,
      email: user.email,
      amount: Math.max(proratedKobo, MIN_CHARGE_KOBO),
      reference: chargeRef,
      metadata: {
        purpose: "ai_upgrade",
        owner_type: ownerType,
        owner_id: ownerId,
        tier,
      },
    });
    if (!charge.status || charge.data?.status !== "success") {
      console.error("Upgrade charge failed", charge);
      return json(
        {
          error:
            "Your card couldn't be charged for the upgrade. Check your card and try again.",
        },
        402,
      );
    }
  }

  const rollback = async (reason: string) => {
    console.error("Upgrade rolled back:", reason);
    // Put the old subscription back so the owner keeps the plan they paid for.
    const restored = await paystack("/subscription/enable", {
      code: sub.paystack_subscription_code,
      token: sub.paystack_email_token,
    });
    if (!restored.status) {
      console.error(
        "CRITICAL: could not re-enable old subscription",
        sub,
        restored,
      );
    }
    if (chargeRef) await refund(chargeRef);
  };

  // 2. Stop the old subscription so only one is billing.
  const off = await paystack("/subscription/disable", {
    code: sub.paystack_subscription_code,
    token: sub.paystack_email_token,
  });
  if (!off.status) {
    await rollback("could not disable old subscription");
    return json(
      { error: "Could not change your plan. Please try again." },
      502,
    );
  }

  // 3. Create the new subscription, starting when the current period ends.
  const periodEndIso = new Date(periodEnd).toISOString();
  const created = await paystack("/subscription", {
    customer: user.email,
    plan: PLAN_CODES[tier],
    authorization: sub.paystack_authorization_code,
    start_date: periodEndIso,
  });
  if (!created.status) {
    await rollback("could not create new subscription");
    return json(
      { error: "Could not change your plan. Please try again." },
      502,
    );
  }

  // 4. Record it. If this fails, undo the Paystack side.
  const { error } = await admin
    .from("ai_subscriptions")
    .update({
      tier,
      paystack_subscription_code: created.data.subscription_code,
      paystack_email_token: created.data.email_token,
      current_period_end: periodEndIso,
      updated_at: new Date().toISOString(),
    })
    .eq("owner_type", ownerType)
    .eq("owner_id", ownerId);

  if (error) {
    await paystack("/subscription/disable", {
      code: created.data.subscription_code,
      token: created.data.email_token,
    });
    await rollback("could not save new subscription");
    return json(
      { error: "Could not change your plan. You haven't been charged." },
      500,
    );
  }

  return json({
    ok: true,
    tier,
    periodEnd: periodEndIso,
    chargedKobo: proratedKobo > 0 ? Math.max(proratedKobo, MIN_CHARGE_KOBO) : 0,
  });
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
