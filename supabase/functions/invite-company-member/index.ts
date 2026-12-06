// supabase/functions/invite-company-member/index.ts
import { createClient } from "npm:@supabase/supabase-js@2";
import { sendCompanyInvitationEmail } from "../_shared/company-invitation-email.ts";

const APP_URL = Deno.env.get("APP_URL")?.trim() ?? "";
const APP_ORIGIN = (() => {
  try {
    return new URL(APP_URL).origin;
  } catch {
    return "";
  }
})();
const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY")?.trim() ?? "";
const FROM_EMAIL = Deno.env.get("INVITE_FROM_EMAIL")?.trim() ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")?.trim() ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")?.trim() ?? "";

const cors = {
  "Access-Control-Allow-Origin": APP_ORIGIN || "null",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Sign in to send invitations" }, 401);

  const missingConfiguration = [
    !APP_ORIGIN && "APP_URL",
    !RESEND_API_KEY && "RESEND_API_KEY",
    !FROM_EMAIL && "INVITE_FROM_EMAIL",
    !SUPABASE_URL && "SUPABASE_URL",
    !SUPABASE_ANON_KEY && "SUPABASE_ANON_KEY",
  ].filter((value): value is string => Boolean(value));
  if (missingConfiguration.length > 0) {
    console.error("Invitation email configuration is missing", missingConfiguration);
    return json(
      { error: "Invitation email delivery is not configured. Contact support." },
      503,
    );
  }

  const body = await req.json().catch(() => null);
  const companyId = body?.companyId;
  const email =
    typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const role = body?.role;
  const permissions = Array.isArray(body?.permissions) ? body.permissions : [];

  if (
    typeof companyId !== "string" ||
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !["admin", "member"].includes(role)
  ) {
    return json({ error: "Missing invitation details" }, 400);
  }

  const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    },
  );

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();
  if (userError || !user) {
    return json({ error: "Your session expired. Sign in and try again." }, 401);
  }

  const { data: token, error: rpcError } = await supabase.rpc(
    "create_company_invitation",
    {
      p_company_id: companyId,
      p_email: email,
      p_role: role,
      p_permissions: permissions,
    },
  );
  if (rpcError) {
    if (rpcError.hint === "rate_limited") {
      return json({ error: "Too many invitation emails. Try again later." }, 429);
    }
    return json({ error: rpcError.message }, 400);
  }

  const [{ data: company }, { data: inviter }] = await Promise.all([
    supabase.from("companies").select("name").eq("id", companyId).maybeSingle(),
    supabase.from("profiles").select("name").eq("id", user.id).maybeSingle(),
  ]);

  const companyName = company?.name ?? "a company";
  const delivery = await sendCompanyInvitationEmail({
    apiKey: RESEND_API_KEY,
    from: FROM_EMAIL,
    to: email,
    companyName,
    inviterName: inviter?.name ?? "A team admin",
    role: role as "admin" | "member",
    appOrigin: APP_ORIGIN,
    token: token as string,
  });

  if (!delivery.ok) {
    console.error("Invitation email delivery failed", {
      status: delivery.status || "network_error",
    });
    return json(
      {
        error: "The invitation was saved, but email delivery could not be confirmed. Use Resend to try again.",
      },
      502,
    );
  }

  return json({ ok: true });
});
