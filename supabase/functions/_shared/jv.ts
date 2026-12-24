import { admin } from "./subscriptions.ts";

export type JvActivation =
  | "activated"
  | "already_paid"
  | "amount_mismatch"
  | "intent_not_found";

export async function activateJvPurchase(charge: any): Promise<JvActivation> {
  const { data, error } = await admin.rpc("jv_activate_purchase", {
    p_reference: charge.reference,
    p_amount_kobo: charge.amount,
    p_paid_at: charge.paid_at ?? new Date().toISOString(),
  });
  if (error) throw error;
  return data as JvActivation;
}
