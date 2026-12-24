"use client";

import { useEffect, useState } from "react";
import { createClient } from "@affilhomes/shared/supabase/client";

import { canTrainDocuments, isLive, type AiRow } from "@/lib/ai-plans";
import { Tier, TIER_ORDER } from "@/lib/ai-tiers";

function toTier(value: unknown): Tier | null {
  return typeof value === "string" && (TIER_ORDER as string[]).includes(value)
    ? (value as Tier)
    : null;
}

export function useAiPlan(ownerType: "company" | "agent", ownerId?: string) {
  const [row, setRow] = useState<AiRow | null>(null);
  const [ready, setReady] = useState(!ownerId);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!ownerId) {
      setRow(null);
      setError(false);
      setReady(true);
      return;
    }
    let cancelled = false;
    setReady(false);
    setError(false);

    createClient()
      .from("ai_subscriptions")
      .select(
        "tier, status, trial_used, trial_ends_at, current_period_end, grace_until",
      )
      .eq("owner_type", ownerType)
      .eq("owner_id", ownerId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError(true);
          setRow(null);
        } else {
          setRow((data as AiRow) ?? null);
        }
        setReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [ownerType, ownerId]);

  const tier = toTier((row as { tier?: unknown } | null)?.tier);

  return {
    row,
    tier,
    ready,
    error,
    live: isLive(row),
    canTrainDocuments: canTrainDocuments(row),
  };
}
