"use client";

import { useEffect, useState } from "react";
import { LuSearch } from "react-icons/lu";
import { Field } from "@affilhomes/shared/ui";
import { Button } from "@affilhomes/shared/ui/Button";
import { PropertySummary } from "@affilhomes/shared/ui/PropertySummary";
import { cn } from "@affilhomes/shared/utils";
import type { FeaturedCard } from "../types";

type Props = {
  query: string;
  candidates: FeaturedCard[];
  highlightId: string | null;
  pending: boolean;
  onFeature: (id: string, untilIso: string | null) => void;
};

export function CandidateSearch({
  query,
  candidates,
  highlightId,
  pending,
  onFeature,
}: Props) {
  const [until, setUntil] = useState("");
  const untilIso = until ? new Date(until).toISOString() : null;

  // Bring the listing that the card linked here into view.
  useEffect(() => {
    if (!highlightId) return;
    document
      .getElementById(`candidate-${highlightId}`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [highlightId, candidates]);

  return (
    <div className="space-y-4">
      <form method="get" role="search" className="flex items-end gap-2">
        <Field
          name="q"
          defaultValue={query}
          placeholder="Search by title or city"
          className="flex-1"
          icon={LuSearch}
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      <Field
        label="End date (optional)"
        name="until"
        type="date"
        value={until}
        onChange={(e) => setUntil(e.target.value)}
      />

      {query.trim() && candidates.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No live, approved listings match &ldquo;{query}&rdquo;.
        </p>
      )}

      <ul className="space-y-3">
        {candidates.map((p) => {
          const highlighted = p.id === highlightId;
          return (
            <li
              key={p.id}
              id={`candidate-${p.id}`}
              className={cn(
                "flex items-center gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4",
                highlighted && "ring-2 ring-primary",
              )}
            >
              <div className="min-w-0 flex-1">
                <PropertySummary
                  title={p.title}
                  location={p.location}
                  price={p.price}
                  image={p.cover}
                  imageCount={p.photoCount}
                />
              </div>
              <Button
                size="sm"
                disabled={pending}
                onClick={() => onFeature(p.id, untilIso)}
              >
                Feature
              </Button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
