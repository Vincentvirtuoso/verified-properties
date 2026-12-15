// Shared AI calling tier module.
// Single source for prices, limits and feature flags. Read by the plans page,
// billing, and start-enquiry-call enforcement. Do not copy these values elsewhere.

export type Tier = "starter" | "growth" | "business";

export interface TierConfig {
  tier: Tier;
  name: string;
  priceNaira: number;
  numbers: number;
  minutesPerMonth: number;
  simultaneousCalls: number;
  documentTraining: boolean;
  customIntroTemplates: boolean;
  salesStyle: boolean;
  recommended?: boolean;
}

export const AI_TIERS: Record<Tier, TierConfig> = {
  starter: {
    tier: "starter",
    name: "Starter",
    priceNaira: 100_000,
    numbers: 1,
    minutesPerMonth: 1000,
    simultaneousCalls: 5,
    documentTraining: false,
    customIntroTemplates: false,
    salesStyle: false,
  },
  growth: {
    tier: "growth",
    name: "Growth",
    priceNaira: 200_000,
    numbers: 1,
    minutesPerMonth: 2000,
    simultaneousCalls: 10,
    documentTraining: true,
    customIntroTemplates: true,
    salesStyle: true,
    recommended: true,
  },
  business: {
    tier: "business",
    name: "Business",
    priceNaira: 400_000,
    numbers: 3,
    minutesPerMonth: 4000,
    simultaneousCalls: 10,
    documentTraining: true,
    customIntroTemplates: true,
    salesStyle: true,
  },
};

export const TIER_ORDER: Tier[] = ["starter", "growth", "business"];

export function tierRank(tier: Tier): number {
  return TIER_ORDER.indexOf(tier);
}

// Top-up minutes bought on top of a plan's monthly allowance.
export const AI_TOP_UP = {
  pricePerMinuteNaira: 200,
  minimumPackMinutes: 60,
} as const;

export function topUpPackPriceNaira(): number {
  return AI_TOP_UP.pricePerMinuteNaira * AI_TOP_UP.minimumPackMinutes; // 12,000
}

// Fixed for now; wording to be revisited. The disclosure stays in every intro.
export const AI_DISCLOSURE = "I'm a virtual assistant.";