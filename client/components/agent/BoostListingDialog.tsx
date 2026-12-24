"use client";

import { useState } from "react";
import { LuRocket } from "react-icons/lu";
import { PopulatedProperty } from "@affilhomes/shared/types";
import { Button } from "@affilhomes/shared/ui/Button";
import { cn } from "@/lib/utils";
import { Modal } from "../ui";

const PRICE_PER_MONTH = 1000;
const MONTH_OPTIONS = [1, 3, 6] as const;

const formatNaira = (amount: number) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(amount);

export type BoostListingDialogProps = {
  listing: PopulatedProperty | null;
  onClose: () => void;
  /** Called with the chosen months. The parent starts payment and the boost. */
  onConfirm: (listing: PopulatedProperty, months: number) => Promise<void>;
};

export function BoostListingDialog({
  listing,
  onClose,
  onConfirm,
}: BoostListingDialogProps) {
  return (
    <Modal open={!!listing} onClose={onClose} className="max-w-md">
      {listing && (
        // keyed so the selection resets each time a different listing opens
        <BoostForm
          key={listing._id}
          listing={listing}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      )}
    </Modal>
  );
}

function BoostForm({
  listing,
  onClose,
  onConfirm,
}: {
  listing: PopulatedProperty;
  onClose: () => void;
  onConfirm: (listing: PopulatedProperty, months: number) => Promise<void>;
}) {
  const [months, setMonths] = useState<number>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Only live listings can be boosted. Confirm this rule with the team.
  const canBoost = listing.status === "active";
  const total = months * PRICE_PER_MONTH;

  const handleConfirm = async () => {
    if (!canBoost || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(listing, months);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "We couldn't start the boost. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-primary/10 p-3 text-primary">
          <LuRocket className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-foreground">
            Boost listing
          </h2>
          <p className="truncate text-sm text-muted">{listing.title}</p>
        </div>
      </div>

      {!canBoost ? (
        <p className="rounded-lg border border-border bg-muted/20 p-4 text-sm text-muted">
          Only live listings can be boosted. Publish this listing first.
        </p>
      ) : (
        <>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-foreground">
              Duration
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {MONTH_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={months === m}
                  onClick={() => setMonths(m)}
                  className={cn(
                    "rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors",
                    months === m
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border text-muted hover:text-foreground",
                  )}
                >
                  {m} {m === 1 ? "month" : "months"}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex items-center justify-between rounded-lg bg-muted/20 p-4">
            <div>
              <p className="text-sm text-muted">Total</p>
              <p className="text-xs text-muted">
                {formatNaira(PRICE_PER_MONTH)} per month
              </p>
            </div>
            <p className="text-xl font-semibold text-foreground">
              {formatNaira(total)}
            </p>
          </div>
        </>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <p className="text-xs leading-relaxed text-muted">
        A boost moves your listing up the results for {months}{" "}
        {months === 1 ? "month" : "months"}. It doesn't guarantee the first
        position, since newer listings and other boosts can still appear above
        it. Boosts are non-refundable once the listing is live.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        {canBoost && (
          <Button
            onClick={handleConfirm}
            isLoading={submitting}
            disabled={submitting}
          >
            Pay {formatNaira(total)} and boost
          </Button>
        )}
      </div>
    </div>
  );
}
