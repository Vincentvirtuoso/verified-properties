"use client";

import { useEffect, useMemo, useState } from "react";
import { LuHouse } from "react-icons/lu";

import { createClient } from "@affilhomes/shared/supabase/client";
import { Badge, Button } from "@affilhomes/shared/ui";
import { PropertyOwnerType } from "@/types";
import { Tier, isAiFeatureEnabled, selectionCap } from "@/lib/ai-tiers";
import Select from "@affilhomes/shared/ui/Select";

type PropertyRow = {
  id: string;
  title: string;
  city: string | null;
  status: string;
  review_status: string | null;
};

// Mirrors assistant_live_listings in the database. The database decides what a call sees.
const isLive = (p: PropertyRow) =>
  p.status === "active" && p.review_status === "approved";

export interface AISelectedPropertiesProps {
  ownerType: PropertyOwnerType;
  ownerId: string;
  tier: Tier;
  canEdit: boolean;
}

export function AISelectedProperties({
  ownerType,
  ownerId,
  tier,
  canEdit,
}: AISelectedPropertiesProps) {
  const supabase = useMemo(() => createClient(), []);
  const [selected, setSelected] = useState<PropertyRow[]>([]);
  const [candidates, setCandidates] = useState<PropertyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState("");

  const enabled = isAiFeatureEnabled("propertySelection");
  const cap = selectionCap(tier);

  useEffect(() => {
    if (!enabled || cap === 0) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    (async () => {
      const ownedQuery = supabase
        .from("properties")
        .select("id, title, city, status, review_status")
        .eq("status", "active")
        .eq("review_status", "approved");

      const scoped =
        ownerType === "company"
          ? ownedQuery.eq("company_id", ownerId)
          : ownedQuery.eq("owner_type", "agent").eq("owner_id", ownerId);

      const [sel, cand] = await Promise.all([
        supabase
          .from("ai_assistant_listings")
          .select("properties(id, title, city, status, review_status)")
          .eq("owner_type", ownerType)
          .eq("owner_id", ownerId),
        scoped,
      ]);

      if (cancelled) return;

      const chosen = (
        (sel.data ?? []) as unknown as { properties: PropertyRow | null }[]
      )
        .map((r) => r.properties)
        .filter((p): p is PropertyRow => !!p);

      setSelected(chosen);
      setCandidates((cand.data ?? []) as PropertyRow[]);
      setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, cap, supabase, ownerType, ownerId]);

  const selectedIds = new Set(selected.map((p) => p.id));
  const addable = candidates.filter((p) => !selectedIds.has(p.id));
  const atCap = selected.length >= cap;

  const add = async () => {
    if (!pick || !canEdit || busy || atCap) return;
    const property = candidates.find((p) => p.id === pick);
    if (!property) return;

    setBusy(true);
    setError(null);
    const { error: insertError } = await supabase
      .from("ai_assistant_listings")
      .insert({
        owner_type: ownerType,
        owner_id: ownerId,
        property_id: pick,
      });
    setBusy(false);

    if (insertError) {
      setError(
        insertError.message.includes("limit reached")
          ? `You've reached the ${cap}-property limit for your plan.`
          : "Couldn't add that property. Please try again.",
      );
      return;
    }

    setSelected((prev) => [...prev, property]);
    setPick("");
  };

  const remove = async (id: string) => {
    if (!canEdit || busy) return;
    setBusy(true);
    setError(null);
    const { error: deleteError } = await supabase
      .from("ai_assistant_listings")
      .delete()
      .eq("owner_type", ownerType)
      .eq("owner_id", ownerId)
      .eq("property_id", id);
    setBusy(false);

    if (deleteError) {
      setError("Couldn't remove that property. Please try again.");
      return;
    }
    setSelected((prev) => prev.filter((p) => p.id !== id));
  };

  if (!enabled) {
    return (
      <div className="flex items-center justify-between rounded-xl border border-border bg-background px-4 py-3">
        <p className="text-sm font-medium text-foreground">
          Property selection
        </p>
        <Badge variant="secondary">Coming soon</Badge>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm mt-4">
      <div className="flex items-start justify-between gap-3 relative">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <LuHouse className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold">
              Properties the assistant can discuss
            </h3>
            <p className="mt-1 text-xs text-muted">
              Only live properties can be added. If one stops being live, the
              assistant tells callers it isn't available.
            </p>
          </div>
        </div>
        {cap > 0 && (
          <Badge
            variant="secondary"
            className="whitespace-nowrap absolute right-0"
          >
            {selected.length} of {cap}
          </Badge>
        )}
      </div>

      {cap === 0 ? (
        <p className="mt-4 rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted">
          Available on Growth and Business.
        </p>
      ) : loading ? (
        <p className="mt-4 text-xs text-muted">Loading properties…</p>
      ) : (
        <>
          <ul className="mt-4 space-y-2">
            {selected.length === 0 && (
              <li className="text-xs text-muted">
                No properties selected yet.
              </li>
            )}
            {selected.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">
                    {p.title}
                  </p>
                  {p.city && <p className="text-xs text-muted">{p.city}</p>}
                  {!isLive(p) && (
                    <p className="mt-0.5 text-xs text-muted">
                      Not live right now. The assistant won't mention it.
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {!isLive(p) && (
                    <Badge variant="secondary">Not available</Badge>
                  )}
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => remove(p.id)}
                      disabled={busy}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {canEdit && (
            <div className="mt-4 flex items-center gap-2">
              <Select
                options={addable.map(({ title, id, city }) => ({
                  label: `${title} ${city ? ` (${city})` : ""}`,
                  value: id,
                }))}
                value={pick}
                onChange={(value) => setPick(value)}
                disabled={atCap || busy || addable.length === 0}
                aria-label="Choose a live property"
                showPlaceholder
                startPlaceholder=""
              />{" "}
              <Button size="sm" onClick={add} disabled={!pick || busy || atCap}>
                Add
              </Button>
            </div>
          )}

          {error && (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
