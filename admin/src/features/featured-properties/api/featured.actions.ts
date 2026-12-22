"use server";

import { revalidatePath } from "next/cache";
import type { ActionResult } from "../types";
import { createAdminServerClient } from "@/lib/supabase-server";

export async function setFeaturedAction(
  id: string,
  featured: boolean,
  until: string | null,
): Promise<ActionResult> {
  if (until && Number.isNaN(Date.parse(until))) {
    return { ok: false, error: "Invalid end date." };
  }

  const supabase = await createAdminServerClient();
  const { error } = await supabase.rpc("admin_set_featured", {
    _property_id: id,
    _featured: featured,
    _until: until,
  });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/featured");
  return { ok: true };
}

export async function reorderFeaturedAction(
  ids: string[],
): Promise<ActionResult> {
  const supabase = await createAdminServerClient();
  const { error } = await supabase.rpc("admin_reorder_featured", { _ids: ids });
  if (error) return { ok: false, error: error.message };

  revalidatePath("/featured");
  return { ok: true };
}
