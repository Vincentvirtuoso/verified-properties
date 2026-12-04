"use server";

import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { redirect } from "next/navigation";
import { createMarketingServerClient } from "@/lib/auth";

const MARKETING_COOKIE_NAME = "sb-marketing-auth-token";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL!;

function safeNext(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//")) return "/partners";
  return value;
}

export async function requestSignInLink(
  formData: FormData,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const next = safeNext(String(formData.get("next") ?? "/partners"));

  if (!email || !email.includes("@")) {
    return { ok: false, error: "Enter a valid email address." };
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: MARKETING_COOKIE_NAME },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            for (const { name, value, options } of list)
              cookieStore.set(name, value, options);
          } catch {}
        },
      },
    },
  );

  await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${SITE_URL}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  return { ok: true };
}

export async function signOut() {
  const supabase = await createMarketingServerClient();
  await supabase.auth.signOut();
  redirect("/");
}