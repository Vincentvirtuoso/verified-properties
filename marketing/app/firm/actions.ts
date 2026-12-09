"use server";

import { revalidatePath } from "next/cache";
import { createMarketingServerClient } from "@/lib/auth";

export async function acknowledgeFirmTerms(formData: FormData) {
  if (formData.get("accept") !== "on") {
    throw new Error(
      "Tick the box to confirm you have read and accept the terms.",
    );
  }

  const firmId = String(formData.get("firmId") ?? "");
  const version = String(formData.get("version") ?? "");
  if (!firmId || !version) throw new Error("Missing firm or terms version.");

  const supabase = await createMarketingServerClient();
  const { error } = await supabase.rpc("firm_acknowledge_terms", {
    _firm_id: firmId,
    _version: version,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/firm");
}
