"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchServerTime } from "@affilhomes/shared/supabase";
import type { PopulatedProperty } from "@affilhomes/shared/types";

export function useHomeCollection(fetcher: () => Promise<PopulatedProperty[]>) {
  const [items, setItems] = useState<PopulatedProperty[]>([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    const before = Date.now();

    Promise.all([fetcher(), fetchServerTime()])
      .then(([rows, serverNow]) => {
        if (cancelled) return;
        const midpoint = (before + Date.now()) / 2;
        setServerOffsetMs(serverNow - midpoint);
        setItems(rows);
        setError(null);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled)
          setError("Could not load properties. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetcher, version]);

  return { items, serverOffsetMs, isLoading, error, reload };
}
