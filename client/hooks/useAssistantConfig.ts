"use client";

import { useEffect, useState } from "react";
import { createClient } from "@affilhomes/shared/supabase/client";
import type { PropertyOwnerType } from "@/types";

export type AssistantConfig = {
  assistant_name: string;
  greeting: string;
  auto_call: boolean;
};

export const ASSISTANT_DEFAULTS: AssistantConfig = {
  assistant_name: "Ada",
  greeting: "",
  auto_call: false,
};

export function useAssistantConfig(
  ownerType: PropertyOwnerType,
  ownerId: string,
) {
  const [config, setConfig] = useState<AssistantConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    createClient()
      .from("ai_assistant_configs")
      .select("assistant_name, greeting, auto_call")
      .eq("owner_type", ownerType)
      .eq("owner_id", ownerId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setConfig(data ?? ASSISTANT_DEFAULTS);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ownerType, ownerId]);

  return { config, setConfig, loading } as const;
}
