"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY!;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const MARKETING_URL = process.env.MARKETING_SITE_URL!;
const PAGE = "/marketing-access";

const ADMIN_COOKIE_NAME = "sb-admin-auth-token";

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

export type ActionResult = { ok: true } | { ok: false; error: string };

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

  const service = createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error: mailError } = await service.auth.admin.inviteUserByEmail(
    email,
    {
      redirectTo: `${MARKETING_URL}/auth/callback`,
    },
  );

  if (mailError) {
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
