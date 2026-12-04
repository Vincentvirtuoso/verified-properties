"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY!;
const MARKETING_URL = process.env.MARKETING_SITE_URL!;
const ADMIN_COOKIE_NAME = "sb-admin-auth-token";
const PAGE = "/marketing-access";

export type ActionResult = { ok: true } | { ok: false; error: string };

async function adminSession() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    cookieOptions: { name: ADMIN_COOKIE_NAME },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) {
            cookieStore.set(name, value, options);
          }
        } catch {}
      },
    },
  });
}

async function sendInviteEmail(
  session: Awaited<ReturnType<typeof adminSession>>,
  inviteId: string,
  email: string,
): Promise<ActionResult> {
  const service = createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { error } = await service.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${MARKETING_URL}/auth/callback`,
  });

  if (error) {
    await session.rpc("super_admin_revoke_marketing_invite", {
      _invite_id: inviteId,
      _reason: "Invite email failed to send",
    });
    return {
      ok: false,
      error: "The invite email failed to send. Please try again.",
    };
  }

  revalidatePath(PAGE);
  return { ok: true };
}

export async function inviteMarketingUser(
  formData: FormData,
): Promise<ActionResult> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const role = String(formData.get("role") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!email || !role || !reason) {
    return { ok: false, error: "Email, role and reason are all required." };
  }

  const session = await adminSession();
  const { data: inviteId, error } = await session.rpc(
    "super_admin_invite_marketing_access",
    { _email: email, _role: role, _reason: reason },
  );
  if (error || !inviteId) {
    return {
      ok: false,
      error: error?.message ?? "Invite could not be created.",
    };
  }

  return sendInviteEmail(session, inviteId, email);
}

export async function inviteFirmMarketingUser(
  formData: FormData,
): Promise<ActionResult> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const firmId = String(formData.get("firmId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!email || !firmId || !reason) {
    return { ok: false, error: "Email, firm and reason are all required." };
  }

  const session = await adminSession();
  const { data: inviteId, error } = await session.rpc(
    "super_admin_invite_firm_access",
    { _email: email, _firm_id: firmId, _reason: reason },
  );
  if (error || !inviteId) {
    return {
      ok: false,
      error: error?.message ?? "Invite could not be created.",
    };
  }

  return sendInviteEmail(session, inviteId, email);
}

export async function revokeMarketingInviteAndAccount(
  inviteId: string,
  email: string,
  reason: string,
): Promise<ActionResult> {
  const session = await adminSession();
  const { error } = await session.rpc("super_admin_revoke_marketing_invite", {
    _invite_id: inviteId,
    _reason: reason,
  });
  if (error) return { ok: false, error: error.message };

  const service = createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data } = await service.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  const stale = data?.users.find(
    (u) =>
      u.email?.toLowerCase() === email.toLowerCase() && !u.email_confirmed_at,
  );
  if (stale) await service.auth.admin.deleteUser(stale.id);

  revalidatePath(PAGE);
  return { ok: true };
}
