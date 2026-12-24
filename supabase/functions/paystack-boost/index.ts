import { createClient } from "npm:@supabase/supabase-js@2";
import { paystack } from "../_shared/paystack.ts";
import { BOOST_MONTHS, BOOST_PRICE_KOBO_PER_MONTH } from "../_shared/boosts.ts";
import { admin } from "../_shared/subscriptions.ts";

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
    console.error("paystack-boost crashed", err);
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
  if (!user?.email) return json({ error: "Please sign in." }, 401);

  const { propertyId, months } = await req.json().catch(() => ({}));
  if (!(BOOST_MONTHS as readonly number[]).includes(months)) {
    return json({ error: "Choose 1, 3 or 6 months." }, 400);
  }
  if (typeof propertyId !== "string") {
    return json({ error: "Missing listing." }, 400);
  }

  const { data: property } = await admin
    .from("properties")
    .select("id, owner_id, company_id, status")
    .eq("id", propertyId)
    .maybeSingle();
  if (!property) return json({ error: "Listing not found." }, 404);

  if (property.status !== "active") {
    return json({ error: "Only live listings can be boosted." }, 409);
  }

  // The listing holder can boost. Company billing managers can boost company listings.
  let allowed = property.owner_id === user.id;
  if (!allowed && property.company_id) {
    const { data } = await userDb.rpc("can_manage_ai_billing", {
      p_owner_type: "company",
      p_owner_id: property.company_id,
    });
    allowed = data === true;
  }
  if (!allowed) {
    return json(
      { error: "You don't have permission to boost this listing." },
      403,
    );
  }

  const body = await paystack("/transaction/initialize", {
    email: user.email,
    amount: months * BOOST_PRICE_KOBO_PER_MONTH,
    callback_url: `${APP_URL}/dashboard/listings?boost=1&verify=1`, // confirm route
    metadata: {
      purpose: "listing_boost",
      property_id: property.id,
      months,
      paid_by: user.id,
      custom_fields: [
        {
          display_name: "Item",
          variable_name: "item",
          value: `Listing boost, ${months} month${months === 1 ? "" : "s"}`,
        },
      ],
    },
  });
  if (!body.status) {
    console.error("Boost initialize failed", body);
    return json({ error: "Could not start payment." }, 502);
  }

  return json({ url: body.data.authorization_url });
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}
