"use client";

import { useEffect, useMemo, useState } from "react";
import { LuCheck, LuChevronLeft, LuScale, LuSearch } from "react-icons/lu";

import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/utils";
import {
  listConsultants,
  requestConsultant,
  type ConsultantSummary,
} from "@affilhomes/shared/supabase/consultants";

// TODO: replace with the fixed lists from the product spec.
const PRACTICE_AREAS = [
  "Property law",
  "Conveyancing",
  "Land title",
  "Commercial leases",
  "Contract review",
];

const PROPERTY_TYPES = ["residential", "commercial", "land"] as const;

// TODO: confirm the fixed reason list with the consent template.
const REQUEST_REASONS = [
  "Review property documents",
  "Advice on payment terms",
  "Help with the sale agreement",
  "Other",
];

const CONSENT_TEMPLATE_VERSION = "consent-v1";
const COMING_SOON = true;

type SortOption = "best" | "name";
type Step = "list" | "consent";

interface ConsultantModalProps {
  open: boolean;
  onClose: () => void;
  enquiryId: string;
}

export function ConsultantModal({ open, onClose, enquiryId }: ConsultantModalProps) {
  const [step, setStep] = useState<Step>("list");
  const [consultants, setConsultants] = useState<ConsultantSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [practiceArea, setPracticeArea] = useState<string>("");
  const [propertyType, setPropertyType] = useState<string>("");
  const [serviceState, setServiceState] = useState<string>("");
  const [sort, setSort] = useState<SortOption>("best");

  const [selected, setSelected] = useState<ConsultantSummary | null>(null);
  const [reason, setReason] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  // Reset and load when the modal opens.
  useEffect(() => {
    if (!open || COMING_SOON) return;

    setStep("list");
    setSelected(null);
    setReason("");
    setAgreed(false);
    setSent(false);
    setError(null);
    setLoading(true);

    let cancelled = false;
    listConsultants()
      .then((rows) => !cancelled && setConsultants(rows))
      .catch(() => !cancelled && setError("Couldn't load consultants. Please try again."))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
    };
  }, [open]);

  // Service states come from the consultants themselves, not a hardcoded list.
  const serviceStates = useMemo(
    () =>
      Array.from(new Set(consultants.flatMap((c) => c.serviceStates))).sort(),
    [consultants],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = consultants.filter((c) => {
      if (q && !`${c.name} ${c.firmName}`.toLowerCase().includes(q)) return false;
      if (practiceArea && !c.practiceAreas.includes(practiceArea)) return false;
      if (propertyType && !c.propertyTypes.includes(propertyType)) return false;
      if (serviceState && !c.serviceStates.includes(serviceState)) return false;
      return true;
    });

    // "best" keeps the server's match order; "name" sorts A–Z.
    return sort === "name"
      ? [...filtered].sort((a, b) => a.name.localeCompare(b.name))
      : filtered;
  }, [consultants, search, practiceArea, propertyType, serviceState, sort]);

  const chooseConsultant = (consultant: ConsultantSummary) => {
    setSelected(consultant);
    setStep("consent");
  };

  const handleSubmit = async () => {
    if (!selected || !agreed || !reason) return;

    setSubmitting(true);
    setError(null);
    try {
      await requestConsultant({
        enquiryId,
        consultantId: selected.id,
        reason,
        consentVersion: CONSENT_TEMPLATE_VERSION,
      });
      setSent(true);
    } catch {
      setError("We couldn't send your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectClass =
    "w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

  if (COMING_SOON) {
  return (
    <Modal open={open} onClose={onClose}>
      <div className="space-y-3 p-6 text-center">
        <LuScale className="mx-auto h-8 w-8 text-primary" />
        <p className="text-base font-bold text-foreground">
          Legal consultants are coming soon
        </p>
        <p className="text-sm leading-relaxed text-muted">
          Soon you'll be able to request a verified legal consultant to review
          the property documents for this enquiry.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          Got it
        </button>
      </div>
    </Modal>
  );
}

  return (
    <Modal open={open} onClose={onClose}>
      <div className="p-5 md:p-6">
        <div className="mb-5 flex items-start gap-3">
          {step === "consent" && !sent && (
            <button
              type="button"
              onClick={() => setStep("list")}
              className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted hover:bg-muted/30 hover:text-foreground"
              aria-label="Back to consultants"
            >
              <LuChevronLeft className="h-5 w-5" />
            </button>
          )}
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-base font-bold text-foreground">
              <LuScale className="h-4 w-4 text-primary" />
              {step === "list" ? "Get a legal consultant" : "Request a consultant"}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {step === "list"
                ? "Legal consultants review property documents and advise you before you buy. Choose one to request."
                : "Review what you are agreeing to before the consultant gets your request."}
            </p>
          </div>
        </div>

        {sent ? (
          <div className="space-y-3 text-sm">
            <p className="flex items-center gap-2 font-semibold text-foreground">
              <LuCheck className="h-4 w-4 text-success" /> Request sent
            </p>
            <p className="text-muted">
              {selected?.name} will accept or decline and explain the terms in your
              enquiry. You will see the reply there.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Back to enquiry
            </button>
          </div>
        ) : step === "list" ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="relative sm:col-span-2">
                <LuSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or firm"
                  className={cn(selectClass, "pl-9")}
                />
              </div>

              <select value={practiceArea} onChange={(e) => setPracticeArea(e.target.value)} className={selectClass} aria-label="Practice area">
                <option value="">All practice areas</option>
                {PRACTICE_AREAS.map((area) => (
                  <option key={area} value={area}>{area}</option>
                ))}
              </select>

              <select value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className={selectClass} aria-label="Property type">
                <option value="">All property types</option>
                {PROPERTY_TYPES.map((type) => (
                  <option key={type} value={type} className="capitalize">{type}</option>
                ))}
              </select>

              <select value={serviceState} onChange={(e) => setServiceState(e.target.value)} className={selectClass} aria-label="Service state">
                <option value="">All states</option>
                {serviceStates.map((state) => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </select>

              <select value={sort} onChange={(e) => setSort(e.target.value as SortOption)} className={selectClass} aria-label="Sort">
                <option value="best">Best match</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            {loading ? (
              <div className="space-y-2" aria-busy="true">
                <div className="h-16 animate-pulse rounded-xl bg-muted/30" />
                <div className="h-16 animate-pulse rounded-xl bg-muted/30" />
              </div>
            ) : visible.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                No consultants match these filters.
              </p>
            ) : (
              <ul className="space-y-2">
                {visible.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => chooseConsultant(c)}
                      className="w-full rounded-xl border border-border bg-background p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-muted/20"
                    >
                      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        {c.name}
                        {c.verified && (
                          <span className="rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-medium text-success">
                            Verified
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">{c.firmName}</p>
                      {c.practiceAreas.length > 0 && (
                        <p className="mt-1.5 text-xs text-muted">
                          {c.practiceAreas.join(" · ")}
                        </p>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="space-y-4 text-sm">
            {selected && (
              <div className="rounded-xl border border-border bg-background p-3.5">
                <p className="font-semibold text-foreground">
                  {selected.name}
                  {selected.verified ? " · Verified" : ""}
                </p>
                <p className="mt-0.5 text-xs text-muted">{selected.firmName}</p>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">
                Why do you need a consultant?
              </label>
              <select value={reason} onChange={(e) => setReason(e.target.value)} className={selectClass}>
                <option value="">Choose a reason</option>
                {REQUEST_REASONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-background p-3.5 text-xs leading-relaxed text-muted">
              <p>The consultant can review the property documents shared for this enquiry and explain them to you.</p>
              <p>The consultant cannot act for you or sign anything on your behalf unless you engage them separately.</p>
              <p>You can withdraw this request at any time from your enquiry.</p>
              <p>
                Your name, contact details and the conversation in this enquiry are shared with the consultant
                once they accept. Read our{" "}
                <a href="/privacy" className="font-semibold text-primary hover:underline">privacy policy</a>{" "}
                and{" "}
                <a href="/consultant-terms" className="font-semibold text-primary hover:underline">consultant terms</a>.
              </p>
            </div>

            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-foreground">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-primary"
              />
              <span>I have read the terms above and agree to be connected with this consultant.</span>
            </label>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!agreed || !reason || submitting}
              className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "Sending..." : "Send request"}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}