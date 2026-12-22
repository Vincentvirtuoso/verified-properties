// features/list-property/components/DiscountSection.tsx
"use client";

import { LuTag } from "react-icons/lu";
import { Field } from "@affilhomes/shared/ui/Field";
import { Checkbox } from "@affilhomes/shared/ui/Checkbox";
import { SectionHeader } from "@affilhomes/shared/ui/SectionHeader";
import { formatPrice } from "@/utils";
import { nowLagosLocal } from "@affilhomes/shared/utils/lagosTime";
import type {
  DiscountDraft,
  ListPropertyFormData,
} from "../hooks/useListPropertyForm";

type Props = {
  formData: ListPropertyFormData;
  error?: string;
  updateField: <K extends keyof ListPropertyFormData>(
    key: K,
    value: ListPropertyFormData[K],
  ) => void;
};

export function DiscountSection({ formData, error, updateField }: Props) {
  const draft = formData.discount;
  const enabled = draft !== null;

  const toggle = (on: boolean) =>
    updateField(
      "discount",
      on ? { kind: "percentage", value: "", endsAt: "" } : null,
    );

  const setDiscount = (patch: Partial<NonNullable<DiscountDraft>>) => {
    if (draft) updateField("discount", { ...draft, ...patch });
  };

  const preview = draft
    ? discountedPreview(formData.price, formData.currency, draft)
    : null;

  return (
    <section>
      <SectionHeader
        icon={LuTag}
        title="Discount"
        description="Optional. Offer a limited-time price."
      />

      <label
        className={`mt-4 flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3.5 transition-all ${
          enabled
            ? "border-primary bg-primary/5"
            : "border-border bg-card hover:border-muted-foreground/30"
        }`}
      >
        <Checkbox
          id="has-discount"
          checked={enabled}
          onChange={(e) => toggle(e.target.checked)}
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-foreground">
            Offer a limited-time discount
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Discounted listings appear in Featured Deals until the offer ends,
            then return to the full price.
          </p>
        </div>
      </label>

      {draft && (
        <div className="mt-4 space-y-4">
          <div
            role="radiogroup"
            aria-label="Discount type"
            className="inline-flex rounded-xl border border-border bg-subtle/50 p-1"
          >
            {(["percentage", "amount"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                role="radio"
                aria-checked={draft.kind === kind}
                onClick={() => setDiscount({ kind })}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  draft.kind === kind
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {kind === "percentage" ? "Percentage off" : "Amount off"}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field
              label={
                draft.kind === "percentage"
                  ? "Discount (%)"
                  : `Discount amount (${formData.currency})`
              }
              name="discountValue"
              type="text"
              inputMode="numeric"
              placeholder="0"
              value={draft.value}
              onChange={(e) =>
                setDiscount({ value: e.target.value.replace(/[^0-9]/g, "") })
              }
              required
            />
            <Field
              label="Offer ends (Lagos time)"
              name="discountEndsAt"
              type="datetime-local"
              min={nowLagosLocal()}
              value={draft.endsAt}
              onChange={(e) => setDiscount({ endsAt: e.target.value })}
              required
            />
          </div>

          {preview && <p className="text-xs text-muted">{preview}</p>}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

function discountedPreview(
  price: string,
  currency: string,
  d: NonNullable<DiscountDraft>,
): string | null {
  const base = Number(price);
  const v = Number(d.value);
  if (!base || !v) return null;
  const result = d.kind === "amount" ? base - v : base * (1 - v / 100);
  if (result <= 0) return null;
  return `Discounted price: ${formatPrice(result, { currency })}`;
}
