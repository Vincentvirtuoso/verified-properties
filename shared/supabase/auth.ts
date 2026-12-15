import { PopulatedUser, Role } from "../types";
import { createClient } from "./client";

export async function signInWithEmail(email: string, password: string) {
  const supabase = createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    throw error;
  }

  return data;
}

export interface SignUpExtras {
  phone?: string;
  whatsappNumber?: string;
  requested_role?: Role;
  admin_reason?: string;
  accountType?: "company" | "agent" | "seeker";
}

export async function signUpWithEmail(
  email: string,
  password: string,
  name?: string,
  extras: SignUpExtras = { },
) {
  const supabase = createClient();

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        name: name ?? "",
        phone: extras.phone ?? "",
        whatsapp_number: extras.whatsappNumber ?? extras.phone ?? "",
        account_type: extras.accountType??"seeker",
      },
    },
  });

  if (error) {
    throw error;
  }

  return data;
}

/** Verify the email OTP sent by Supabase for a signup or signup resend. */
export async function verifySignupEmailOtp(email: string, token: string) {
  const { data, error } = await createClient().auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type: "email",
  });
  if (error) throw error;
  return data;
}

/** Resend the Supabase signup confirmation email (configured to contain an OTP). */
export async function resendSignupEmailOtp(email: string): Promise<void> {
  const { error } = await createClient().auth.resend({
    type: "signup",
    email: email.trim(),
  });
  if (error) throw error;
}

export async function signOut() {
  const supabase = createClient();

  const { error } = await supabase.auth.signOut();

  if (error) {
    throw error;
  }
}

export async function sendPasswordResetEmail(email: string) {
  const supabase = createClient();

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
  });

  if (error) {
    throw error;
  }
}

export async function updatePassword(password: string) {
  const supabase = createClient();

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    throw error;
  }
}

/**
 * Returns the signed-in auth user. Uses getUser(), which re-validates
 * the session with Supabase Auth instead of trusting local storage.
 */
export async function getCurrentUser() {
  const supabase = createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    if (error.name === "AuthSessionMissingError") return null;
    throw error;
  }

  return user ?? null;
}

export async function getCurrentProfile() {
  const supabase = createClient();

  const user = await getCurrentUser();

  if (!user) {
    return null;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Updates the caller's profile. Privileged columns (email, verification
 * flags, company link, company role, agent verification) are enforced
 * server-side by the guard_profile_update() trigger.
 */
export async function updateCurrentProfile(
  userId: string,
  updates: Record<string, unknown>,
) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("profiles")
    .update(updates)
    .eq("id", userId)
    .select("*")
    .single();

  if (error) {
    throw error;
  }

  return data;
}
