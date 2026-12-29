// Shared AI calling tier module.
// Single source for prices, limits, tier entitlements and feature flags.
// Read by the plans page, billing, start-enquiry-call enforcement and the
// settings page. Copy this file unchanged to supabase/functions/_shared/ai-tiers.ts.

export type Tier = "starter" | "growth" | "business";

export interface TierConfig {
  tier: Tier;
  name: string;
  priceNaira: number;
  numbers: number;
  minutesPerMonth: number;
  simultaneousCalls: number;
  /** Tier entitlement. Also needs the feature flag below to be on. */
  documentTraining: boolean;
  customIntroTemplates: boolean;
  salesStyle: boolean;
  /** Max properties the assistant can talk about. 0 means not available. */
  propertySelectionCap: number;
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
    propertySelectionCap: 0,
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
    propertySelectionCap: 5,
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
    propertySelectionCap: 10,
  },
};

export const TIER_ORDER: Tier[] = ["starter", "growth", "business"];

export function tierRank(tier: Tier): number {
  return TIER_ORDER.indexOf(tier);
}

/**
 * Feature flags for features that are built but not yet released.
 * Turning a flag on is a deploy, so "coming soon" is enforced on the server
 * too, not only hidden in the UI.
 */
export const AI_FEATURES = {
  documentTraining: { enabled: false },
  propertySelection: { enabled: true },
} as const;

export type AiFeature = keyof typeof AI_FEATURES;

export function isAiFeatureEnabled(feature: AiFeature): boolean {
  return AI_FEATURES[feature].enabled;
}

/** A tier can use document training only if the tier includes it and the feature is on. */
export function canUseDocumentTraining(tier: Tier): boolean {
  return (
    AI_TIERS[tier].documentTraining && isAiFeatureEnabled("documentTraining")
  );
}

/** Max selectable properties for a tier, or 0 if property selection is off. */
export function selectionCap(tier: Tier): number {
  if (!isAiFeatureEnabled("propertySelection")) return 0;
  return AI_TIERS[tier].propertySelectionCap;
}

// Top-up minutes bought on top of a plan's monthly allowance.
export const AI_TOP_UP = {
  pricePerMinuteNaira: 200,
  minimumPackMinutes: 60,
} as const;

export function topUpPackPriceNaira(): number {
  return AI_TOP_UP.pricePerMinuteNaira * AI_TOP_UP.minimumPackMinutes; // 12,000
}

export const AI_DISCLOSURE = "I'm a virtual assistant.";
