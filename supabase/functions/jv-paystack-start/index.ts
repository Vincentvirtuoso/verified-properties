import { createClient } from "npm:@supabase/supabase-js@2";
import { paystack } from "../_shared/paystack.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const APP_URL = Deno.env.get("APP_URL")!;

const cors = {
  "Access-Control-Allow-Origin": APP_URL,
  "Access-Control-Allow-Headers":
    "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const FRIENDLY: Record<string, { status: number; message: string }> = {
  not_authenticated: { status: 401, message: "Please sign in." },
  not_eligible: {
    status: 403,
    message: "Verify your account before subscribing to JV requests.",
  },
  billing_not_allowed: {
    status: 403,
    message:
      "Only the company owner or an admin with billing access can buy this.",
  },
  invalid_plan: { status: 400, message: "Choose a valid plan." },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  try {
    return await handle(req);
  } catch (err) {
    console.error("jv-paystack-start crashed", err);
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});

async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ error: "method not allowed" }, 405);

  const token = req.headers.get("authorization")?.replace("Bearer ", "") ?? "";

  // User-scoped client, so auth.uid() drives the eligibility and billing checks.
  const userDb = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: userData } = await userDb.auth.getUser(token);
  const user = userData?.user;
  if (!user) return json({ error: "Please sign in." }, 401);

  const { ownerType, ownerId, planId } = await req.json().catch(() => ({}));
  if (
    !["agent", "company"].includes(ownerType) ||
    typeof ownerId !== "string" ||
    !["weekly", "monthly", "yearly"].includes(planId)
  ) {
    return json({ error: "Choose a valid plan." }, 400);
  }

  const { data, error } = await userDb.rpc("jv_start_purchase", {
    p_owner_type: ownerType,
    p_owner_id: ownerId,
    p_plan_id: planId,
  });

  if (error) {
    const code = error.message.trim();
    const mapped = FRIENDLY[code];
    return json(
      { error: mapped?.message ?? "Could not start checkout." },
      mapped?.status ?? 400,
    );
  }

  const init = await paystack("/transaction/initialize", {
    email: data.email,
    amount: data.amountKobo,
    reference: data.reference,
    callback_url: `${APP_URL}/jv-opportunity/subscribe/return?verify=1`,
    metadata: {
      purpose: "jv_access",
      paid_by: user.id,
      owner_type: ownerType,
      owner_id: ownerId,
      plan_id: planId,
      custom_fields: [
        {
          display_name: "Item",
          variable_name: "item",
          value: `JV access, ${planId}`,
        },
      ],
    },
  });

  if (!init.status) {
    console.error("JV initialize failed", init);
    return json({ error: "Could not start payment." }, 502);
  }

  return json({ reference: data.reference, url: init.data.authorization_url });
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
