import { createAdminServerClient } from "@/lib/supabase-server";
import { FEATURED_COLUMNS } from "../constants";
import type { FeaturedCard, FeaturedRow } from "../types";
import { toFeaturedCard } from "./featured.mappers";

export async function getFeaturedProperties(): Promise<FeaturedCard[]> {
  const supabase = await createAdminServerClient();
  const { data, error } = await supabase
    .from("properties")
    .select(FEATURED_COLUMNS)
    .eq("tier", "featured")
    .order("featured_position", { ascending: true });

  if (error) throw new Error(`featured query failed: ${error.message}`);
  return ((data ?? []) as FeaturedRow[]).map(toFeaturedCard);
}

export async function searchFeaturableProperties(
  query: string,
): Promise<FeaturedCard[]> {
  const term = query.trim().replace(/[%_,()]/g, "");
  if (!term) return [];

  const supabase = await createAdminServerClient();
  const { data, error } = await supabase
    .from("properties")
    .select(FEATURED_COLUMNS)
    .eq("status", "active")
    .eq("review_status", "approved")
    .neq("tier", "featured")
    .or(`title.ilike.%${term}%,city.ilike.%${term}%`)
    .limit(20);

  if (error) throw new Error(`search failed: ${error.message}`);
  return ((data ?? []) as FeaturedRow[]).map(toFeaturedCard);
}
