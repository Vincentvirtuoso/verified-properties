import { createClient } from "npm:@supabase/supabase-js@2";
import { paystackGet } from "../_shared/paystack.ts";
import { startSubscription } from "../_shared/subscriptions.ts";
import { activateBoost } from "../_shared/boosts.ts";
import { activateJvPurchase } from "../_shared/jv.ts";
import { ensureAssistantConfig } from "../_shared/assistant.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const APP_URL = Deno.env.get("APP_URL")!;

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
    console.error("paystack-verify-subscription crashed", err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});

async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const token = req.headers.get("authorization")?.replace("Bearer ", "") ?? "";

  const userDb = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const admin = createClient(
    SUPABASE_URL,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: userData } = await userDb.auth.getUser(token);
  const user = userData?.user;
  if (!user) return json({ error: "Please sign in." }, 401);

  const { reference } = await req.json().catch(() => ({}));
  if (
    typeof reference !== "string" ||
    !/^[A-Za-z0-9_.-]{4,100}$/.test(reference)
  ) {
    return json({ error: "Invalid reference." }, 400);
  }

  // Ask Paystack directly. Never trust the client's word that it paid.
  const res = await paystackGet(
    `/transaction/verify/${encodeURIComponent(reference)}`,
  );
  if (!res.status) return json({ error: "Could not verify payment." }, 502);
  if (res.data?.status !== "success") return json({ status: "pending" });

  const charge = res.data;

  if (charge.metadata?.purpose === "listing_boost") {
    if (charge.metadata.paid_by !== user.id) {
      return json({ error: "Not your payment." }, 403);
    }
    const result = await activateBoost(charge);
    return json({ status: result });
  }

  if (charge.metadata?.purpose === "jv_access") {
    if (charge.metadata.paid_by !== user.id) {
      return json({ error: "Not your payment." }, 403);
    }
    const result = await activateJvPurchase(charge);
    return json({ status: result });
  }

  const { purpose, owner_type, owner_id } = charge.metadata ?? {};
  if (purpose !== "ai_trial" && purpose !== "ai_start") {
    return json({ error: "Not an AI payment." }, 400);
  }

  // Same permission rule as initialize and cancel.
  const { data: allowed } = await userDb.rpc("can_manage_ai_billing", {
    p_owner_type: owner_type,
    p_owner_id: owner_id,
  });
  if (!allowed) {
    return json(
      {
        error: "You don't have permission to manage billing for this company.",
      },
      403,
    );
  }

  const result = await startSubscription(charge, purpose === "ai_trial");
  await ensureAssistantConfig(admin, owner_type, owner_id);
  return json({ status: result });
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
