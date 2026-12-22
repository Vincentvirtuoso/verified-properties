import type { ListingDiscount } from "../types/property";

export type DiscountError =
  | "needs_value"
  | "bad_percentage"
  | "needs_end_date"
  | "end_date_in_past";

export function validateDiscount(
  discount: ListingDiscount | null | undefined,
  nowMs = Date.now(),
): DiscountError | null {
  if (!discount) return null;
  const hasValue = discount.amount != null || discount.percentage != null;
  if (!hasValue) return "needs_value";
  if (
    discount.percentage != null &&
    (discount.percentage <= 0 || discount.percentage > 100)
  )
    return "bad_percentage";
  if (!discount.endsAt) return "needs_end_date";
  if (Date.parse(discount.endsAt) <= nowMs) return "end_date_in_past";
  return null;
}
