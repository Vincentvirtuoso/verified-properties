import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const DEFAULT_NAMES = [
  "Ada",
  "Tolu",
  "Chinwe",
  "Ifeoma",
  "Kemi",
  "Emeka",
  "Bisi",
  "Tayo",
];

export const ASSISTANT_NAMES = [
  // Starter
  { name: "Ada", gender: "female", minTier: "starter", voice: "Callirrhoe" },
  { name: "Victoria", gender: "female", minTier: "starter", voice: "Zephyr" },

  // Growth and Business
  { name: "Amaka", gender: "female", minTier: "growth", voice: "Gacrux" }, // ah-MAH-kah
  {
    name: "Chioma",
    gender: "female",
    minTier: "growth",
    voice: "Vindemiatrix",
  }, // chee-OH-mah
  { name: "Zainab", gender: "female", minTier: "growth", voice: "Kore" }, // zah-EE-nab
  { name: "Emeka", gender: "male", minTier: "growth", voice: "Algenib" }, // eh-MEH-kah
  { name: "Musa", gender: "male", minTier: "growth", voice: "Iapetus" }, // MOO-sah
  { name: "Chidi", gender: "male", minTier: "growth", voice: "Enceladus" }, // CHEE-dee
] as const;

export const DEFAULT_ROLE = "Virtual Assistant";

// Creates the default config once. An existing config (for example after a
// resubscription) is left alone.
export async function ensureAssistantConfig(
  admin: SupabaseClient,
  ownerType: "agent" | "company",
  ownerId: string,
) {
  const name = DEFAULT_NAMES[Math.floor(Math.random() * DEFAULT_NAMES.length)];
  const { error } = await admin.from("ai_assistant_configs").upsert(
    {
      owner_type: ownerType,
      owner_id: ownerId,
      company_id: ownerType === "company" ? ownerId : null,
      assistant_name: name,
      role: DEFAULT_ROLE,
      greeting: "",
      auto_call: false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "owner_type,owner_id", ignoreDuplicates: true },
  );
  if (error) throw error;
}
