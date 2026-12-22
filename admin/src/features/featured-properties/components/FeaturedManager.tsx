"use client";

import { useFeaturedActions } from "../hooks/useFeaturedActions";
import {
  reorderFeaturedAction,
  setFeaturedAction,
} from "../api/featured.actions";
import type { FeaturedCard, FeaturedRow } from "../types";
import { FeaturedList } from "./FeaturedList";
import { CandidateSearch } from "./CandidateSearch";
import { Alert } from "@affilhomes/shared/ui/Alert";

type Props = {
  featured: FeaturedCard[];
  candidates: FeaturedCard[];
  query: string;
  highlightId: string | null;
};

export function FeaturedManager({ featured, candidates, query, highlightId }: Props) {
  const { pending, error = "Error occurred", run } = useFeaturedActions();

  const handleMove = (index: number, dir: -1 | 1) => {
    const ids = featured.map((r) => r.id);
    const target = index + dir;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    run(() => reorderFeaturedAction(ids));
  };

  const handleRemove = (id: string) =>
    run(() => setFeaturedAction(id, false, null));

  const handleFeature = (id: string, untilIso: string | null) =>
    run(() => setFeaturedAction(id, true, untilIso));

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-lg font-semibold">Featured on homepage</h2>
        <FeaturedList
          rows={featured}
          pending={pending}
          onMove={handleMove}
          onRemove={handleRemove}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Add a property</h2>
        {error && <Alert>{error}</Alert>}
        <CandidateSearch
          query={query}
          candidates={candidates}
          pending={pending}
          highlightId={highlightId}
          onFeature={handleFeature}
        />
      </section>
    </div>
  );
}
