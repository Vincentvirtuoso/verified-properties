// Affilhomes consultant fee: 10% of the property price.
// Fixed rule, the same for every firm. Not a sort option.
export const CONSULTANT_FEE_RATE = 0.1;

// Returns the fee in naira, rounded to the nearest kobo.
export function consultantFee(propertyPriceNgn: number): number {
  if (!Number.isFinite(propertyPriceNgn) || propertyPriceNgn < 0) {
    throw new RangeError("Property price must be a non-negative number");
  }
  return Math.round(propertyPriceNgn * CONSULTANT_FEE_RATE * 100) / 100;
}
