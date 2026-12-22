"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@affilhomes/shared/supabase/client";

export type ListingDetail = {
  id: string;
  title: string;
  imageUrl: string | null;
};

type ImageRow = { url: string | null; sort_order: number | null };

/**
 * Loads title and cover photo for the given listing IDs.
 * Cover photo = the property_images row with the lowest sort_order.
 * Returns a map keyed by listing ID; missing IDs mean "not loaded yet or not visible".
 */
export function useListingDetails(ids: string[]) {
  const supabase = useMemo(() => createClient(), []);
  const key = useMemo(() => [...new Set(ids)].sort().join(","), [ids]);
  const [details, setDetails] = useState<Record<string, ListingDetail>>({});

  useEffect(() => {
    if (!key) return;
    let cancelled = false;

    supabase
      .from("properties")
      .select("id, title, property_images(url, sort_order)")
      .in("id", key.split(","))
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          console.error("Failed to load listing details:", error);
          return;
        }

        const next: Record<string, ListingDetail> = {};
        for (const row of data ?? []) {
          const images = (row.property_images ?? []) as ImageRow[];
          const cover = [...images].sort(
            (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
          )[0];

          next[row.id] = {
            id: row.id,
            title: row.title ?? "Untitled listing",
            imageUrl: cover?.url ?? null,
          };
        }
        setDetails(next);
      });

    return () => {
      cancelled = true;
    };
  }, [key, supabase]);

  return details;
}

