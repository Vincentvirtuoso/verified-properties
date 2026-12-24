"use client";

import { useEffect, useState } from "react";
import { createClient } from "@affilhomes/shared/supabase/client";
import type { PropertyOwnerType } from "@/types";

export type AssistantConfig = {
  assistant_name: string;
  greeting: string;
  auto_call: boolean;
  role: string;
};

export const ASSISTANT_ROLES = [
  { value: "sales-manager", label: "Sales manager" },
  { value: "sales-agent", label: "Sales agent" },
  { value: "leasing-agent", label: "Leasing agent" },
  { value: "property-consultant", label: "Property consultant" },
  { value: "client-relations", label: "Client relations" },
  { value: "customer-support", label: "Customer support" },
];

export const DEFAULT_ROLE = ASSISTANT_ROLES[0].value;

export const ASSISTANT_DEFAULTS: AssistantConfig = {
  assistant_name: "Ada",
  greeting: "",
  auto_call: false,
  role: DEFAULT_ROLE,
};

/** Read-only. Editing happens in the settings component. */
export function useAssistantConfig(
  ownerType: PropertyOwnerType,
  ownerId: string,
) {
  const [config, setConfig] = useState<AssistantConfig | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    createClient()
      .from("ai_assistant_configs")
      .select("assistant_name, greeting, auto_call, role")
      .eq("owner_type", ownerType)
      .eq("owner_id", ownerId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError("Couldn't load your assistant settings.");
          return;
        }
        setConfig(data ?? ASSISTANT_DEFAULTS);
      });

    return () => {
      cancelled = true;
    };
  }, [ownerType, ownerId]);

  return {
    config,
    loading: config === null && error === null,
    error,
    setConfig,
  } as const;
}
