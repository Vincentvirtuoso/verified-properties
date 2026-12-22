"use client";
import { useEffect, useState } from "react";
import {
  fetchFeaturedProperties,
  fetchFeaturedCampaign,
} from "@affilhomes/shared/supabase";
import type { PopulatedProperty } from "@affilhomes/shared/types";

export function useFeaturedData() {
  const [properties, setProperties] = useState<PopulatedProperty[]>([]);
  const [campaign, setCampaign] = useState<{
    endsAt: string | null;
    serverOffsetMs: number;
  }>({
    endsAt: null,
    serverOffsetMs: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all([fetchFeaturedProperties(), fetchFeaturedCampaign()])
      .then(([rows, c]) => {
        if (cancelled) return;
        setProperties(rows);
        setCampaign(c);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled)
          setError("Could not load featured deals. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { properties, campaign, isLoading, error };
}
