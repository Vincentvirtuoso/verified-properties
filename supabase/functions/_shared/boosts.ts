import { refund } from "./paystack.ts";
import { admin, claimCharge } from "./subscriptions.ts";

export const BOOST_MONTHS = [1, 3, 6] as const;
export const BOOST_PRICE_KOBO_PER_MONTH = 100_000; // ₦1,000

export type BoostResult = "active" | "duplicate" | "failed";

/** Adds calendar months in UTC, clamping to the last day of the target month. */
function addMonthsClamped(from: Date, months: number): Date {
  const day = from.getUTCDate();
  const result = new Date(from);
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

/**
 * Activates a boost from a successful charge. Safe to call from the webhook
 * and from manual verify: the first caller to claim the reference does the work.
 */
export async function activateBoost(charge: any): Promise<BoostResult> {
  const meta = charge.metadata ?? {};
  const propertyId: string | undefined = meta.property_id;
  const months = Number(meta.months);
  const paidBy: string | undefined = meta.paid_by;

  // Check the amount against the server's price, not the client's.
  const expectedKobo = months * BOOST_PRICE_KOBO_PER_MONTH;
  if (
    !propertyId ||
    !paidBy ||
    !(BOOST_MONTHS as readonly number[]).includes(months) ||
    charge.amount !== expectedKobo
  ) {
    console.error("Invalid boost charge", {
      propertyId,
      months,
      amount: charge.amount,
    });
    await refund(charge.reference);
    return "failed";
  }

  const claimed = await claimCharge(charge.reference, "listing", propertyId);
  if (!claimed) return "duplicate";

  // A failed boost is refunded. The claim stays in place, so a retry can't refund twice.
  const fail = async (): Promise<BoostResult> => {
    await refund(charge.reference);
    return "failed";
  };

  const { data: property, error: propErr } = await admin
    .from("properties")
    .select("id, boost_ends_at")
    .eq("id", propertyId)
    .maybeSingle();
  if (propErr || !property) {
    console.error("Boost: listing not found", propertyId, propErr);
    return fail();
  }

  // Extend from the current boost if one is running, otherwise start now.
  const now = new Date();
  const currentEnd = property.boost_ends_at
    ? new Date(property.boost_ends_at)
    : null;
  const startsAt = currentEnd && currentEnd > now ? currentEnd : now;
  const endsAt = addMonthsClamped(startsAt, months);

  const { data: boost, error: insErr } = await admin
    .from("listing_boosts")
    .insert({
      property_id: propertyId,
      paid_by: paidBy,
      months,
      amount_kobo: charge.amount,
      paystack_reference: charge.reference,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    .select("id")
    .single();
  if (insErr || !boost) {
    console.error("Boost insert failed", insErr);
    return fail();
  }

  // Only update if nobody else changed the boost end since we read it.
  // If someone did, this boost would overwrite their time, so refund instead.
  const base = admin
    .from("properties")
    .update({
      active_boost_id: boost.id,
      boost_ends_at: endsAt.toISOString(),
    })
    .eq("id", propertyId);
  const { data: updated, error: updErr } = await (
    property.boost_ends_at
      ? base.eq("boost_ends_at", property.boost_ends_at)
      : base.is("boost_ends_at", null)
  ).select("id");

  if (updErr || !updated?.length) {
    console.error("Boost conflict or update failed", updErr);
    await admin.from("listing_boosts").delete().eq("id", boost.id);
    return fail();
  }

  return "active";
}
