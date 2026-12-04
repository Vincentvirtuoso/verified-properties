"use server";

import { redirect } from "next/navigation";
import { createMarketingServerClient } from "@/lib/auth";

const DEV_LOGIN_ENABLED =
  process.env.NODE_ENV === "development" &&
  process.env.DEV_PASSWORD_LOGIN === "true";

const TEST_EMAILS = ["felix-partner@gmail.com", "felix-strategy@gmail.com"];

export async function devPasswordSignIn(formData: FormData) {
  if (!DEV_LOGIN_ENABLED) {
    throw new Error("Dev sign-in is disabled");
  }

  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/partners");

  if (!TEST_EMAILS.includes(email)) {
    throw new Error("Not a test account");
  }

  const supabase = await createMarketingServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    redirect("/sign-in?error=invalid_link");
  }

  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/partners");
}
