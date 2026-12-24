import { createClient } from "npm:@supabase/supabase-js@2";
import { paystack, refund } from "./paystack.ts";

export const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

export const PLAN_CODES: Record<string, string> = {
  starter: Deno.env.get("PAYSTACK_STARTER_PLAN_CODE")!,
  growth: Deno.env.get("PAYSTACK_GROWTH_PLAN_CODE")!,
  business: Deno.env.get("PAYSTACK_BUSINESS_PLAN_CODE")!,
};
export const PRICE_KOBO: Record<string, number> = {
  starter: 10_000_000,
  growth: 20_000_000,
  business: 40_000_000,
};
export const TRIAL_DAYS = 7;
export const PERIOD_DAYS = 30;
export const GRACE_DAYS = 3;

export type StartResult = "trialing" | "active" | "duplicate" | "failed";

/**
 * Starts (or replaces) an AI subscription from a successful charge.
 * Safe to call from both the webhook and manual verify: the first caller
 * to claim the charge reference does the work, the others get "duplicate".
 */
export async function startSubscription(
  charge: any,
  trial: boolean,
): Promise<StartResult> {
  const { owner_type, owner_id, tier } = charge.metadata ?? {};
  const auth = charge.authorization;

  if (!auth?.reusable || !PLAN_CODES[tier]) {
    console.error("Cannot start AI subscription", { owner_id, tier });
    if (trial) await refund(charge.reference);
    return "failed";
  }

  const claimed = await claimCharge(charge.reference, owner_type, owner_id);
  if (!claimed) return "duplicate";

  // Releasing the claim lets a retry (webhook redelivery or a manual verify
  // click) run again. A trial charge is refunded on failure.
  const fail = async (): Promise<StartResult> => {
    await releaseClaim(charge.reference);
    if (trial) await refund(charge.reference);
    return "failed";
  };

  const { data: existing } = await admin
    .from("ai_subscriptions")
    .select("status, paystack_subscription_code, paystack_email_token")
    .eq("owner_type", owner_type)
    .eq("owner_id", owner_id)
    .maybeSingle();

  // Paid start over a trial: stop the trial's day-7 billing first.
  if (
    !trial &&
    existing?.status === "trialing" &&
    existing.paystack_subscription_code
  ) {
    const off = await paystack("/subscription/disable", {
      code: existing.paystack_subscription_code,
      token: existing.paystack_email_token,
    });
    if (!off.status) {
      console.error("Could not disable trial subscription", existing, off);
      return fail();
    }
  }

  const startDate = new Date(
    Date.now() + (trial ? TRIAL_DAYS : PERIOD_DAYS) * 86_400_000,
  );

  const sub = await paystack("/subscription", {
    customer: charge.customer.email,
    plan: PLAN_CODES[tier],
    authorization: auth.authorization_code,
    start_date: startDate.toISOString(),
  });

  if (!sub.status) {
    console.error("Subscription create failed", sub);
    return fail();
  }

  const { error } = await admin.from("ai_subscriptions").upsert(
    {
      owner_type,
      owner_id,
      tier,
      status: trial ? "trialing" : "active",
      trial_used: true,
      trial_ends_at: trial ? startDate.toISOString() : null,
      current_period_end: startDate.toISOString(),
      grace_until: null,
      paystack_customer_code: charge.customer.customer_code,
      paystack_subscription_code: sub.data.subscription_code,
      paystack_email_token: sub.data.email_token,
      paystack_authorization_code: auth.authorization_code,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "owner_type,owner_id" },
  );

  if (error) {
    // The Paystack subscription exists but we couldn't record it.
    // Disable it so the owner isn't billed for a subscription we don't track.
    console.error("ai_subscriptions upsert failed", error, sub.data);
    await paystack("/subscription/disable", {
      code: sub.data.subscription_code,
      token: sub.data.email_token,
    });
    return fail();
  }

  if (trial) await refund(charge.reference);
  return trial ? "trialing" : "active";
}

export async function updateBySubscription(
  code: string,
  patch: Record<string, unknown>,
) {
  const { error } = await admin
    .from("ai_subscriptions")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("paystack_subscription_code", code);
  if (error) console.error("updateBySubscription failed", code, error);
}

export async function claimCharge(
  reference: string,
  ownerType: string,
  ownerId: string,
): Promise<boolean> {
  const { error } = await admin
    .from("ai_charge_claims")
    .insert({ reference, owner_type: ownerType, owner_id: ownerId });
  if (!error) return true;
  if (error.code === "23505") return false; // already claimed
  throw error;
}

async function releaseClaim(reference: string) {
  const { error } = await admin
    .from("ai_charge_claims")
    .delete()
    .eq("reference", reference);
  if (error) console.error("releaseClaim failed", reference, error);
}
