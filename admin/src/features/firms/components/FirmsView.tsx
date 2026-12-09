"use client";

import { useState } from "react";
import { Alert } from "@affilhomes/shared/ui/Alert";
import { Checkbox, Field, Skeleton } from "@affilhomes/shared/ui";
import {
  AskReason,
  Empty,
  ReloadButton,
  StatusPill,
} from "@/components/ui/ReviewActions";
import { useAdminList } from "@/hooks/useAdminList";
import {
  createFirm,
  fetchFirms,
  setFirmStatus,
  setFirmVerification,
  uploadFirmEvidence,
  type FirmRow,
  type FirmStatus,
} from "../api";
import FileUpload from "@affilhomes/shared/ui/FileUpload";

export const PRACTICE_AREAS = [
  "Property purchase and sale agreements",
  "Title investigation and due diligence",
  "Certificate of occupancy and land registration",
  "Governor's consent",
  "Tenancy and leases",
  "Developer agreements and off-plan purchases",
  "Joint ventures and partnership agreements",
  "Mortgage and property financing",
  "Inheritance and family land disputes",
  "Property litigation and disputes",
  "Planning, building and approvals",
  "Corporate and company real estate",
];

const STATUS_LABEL: Record<
  FirmStatus,
  { label: string; tone: "neutral" | "success" | "warning" | "danger" }
> = {
  draft: { label: "Draft", tone: "neutral" },
  listed: { label: "Listed", tone: "success" },
  suspended: { label: "Suspended", tone: "danger" },
};

const DRAFT_SUGGESTIONS = [
  "Draft created ahead of verification and terms acknowledgment.",
  "Firm details received; verification to follow.",
  "Firm referred for onboarding; verification to follow.",
];

function stageOf(f: FirmRow): string {
  if (f.status === "suspended") return "Suspended";
  if (f.status === "listed") return "Live in directory";
  if (f.verificationStatus === "rejected") return "Verification rejected";
  if (f.verificationStatus !== "verified") return "Awaiting verification";
  if (!f.termsAcknowledged) return "Awaiting terms acknowledgment";
  return "Ready to list";
}

function canList(f: FirmRow): boolean {
  return (
    f.status === "draft" &&
    f.verificationStatus === "verified" &&
    f.termsAcknowledged
  );
}

function slugify(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function FirmCardSkeleton() {
  return (
    <li
      className="rounded-2xl border border-border bg-card p-4 sm:p-5"
      aria-hidden="true"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <Skeleton className="mt-2 h-4 w-64" />
      <Skeleton className="mt-3 h-3 w-full max-w-md" />
      <div className="mt-4 flex flex-wrap gap-3 border-t border-border pt-4">
        <Skeleton className="h-8 w-28 rounded-lg" />
        <Skeleton className="h-8 w-32 rounded-lg" />
      </div>
    </li>
  );
}

function FirmsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading firms…</span>
      <ul className="space-y-3">
        {Array.from({ length: count }).map((_, i) => (
          <FirmCardSkeleton key={i} />
        ))}
      </ul>
    </div>
  );
}

export function FirmsView() {
  const { rows, error, reload, loading } = useAdminList<FirmRow>(
    fetchFirms,
    [],
  );

  return (
    <section className="space-y-8" aria-label="Firms">
      <CreateFirmForm onCreated={reload} />

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">Firms</h2>
        <ReloadButton reload={reload} loading={loading} />
      </div>

      {error && <Alert onRetry={reload}>{error}</Alert>}
      {!rows && !error && <FirmsSkeleton />}

      {rows && rows.length === 0 && (
        <Empty title="No firms yet" message="Create a firm above to begin." />
      )}

      {rows && rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map((firm) => (
            <FirmCard key={firm.id} firm={firm} onChanged={reload} />
          ))}
        </ul>
      )}
    </section>
  );
}

function FirmCard({
  firm,
  onChanged,
}: {
  firm: FirmRow;
  onChanged: () => void;
}) {
  const status = STATUS_LABEL[firm.status];
  const [files, setFiles] = useState<File[]>([]);

  const [uploaded, setUploaded] = useState<string[]>([]);

  const [uploaderKey, setUploaderKey] = useState(0);

  const needsVerification =
    firm.status !== "suspended" && firm.verificationStatus !== "verified";

  const hasEvidence = files.length > 0 || uploaded.length > 0;

  function resetUploader() {
    setFiles([]);
    setUploaded([]);
    setUploaderKey((k) => k + 1);
  }

  async function verify(reason: string) {
    const evidence =
      uploaded.length > 0 ? uploaded : await uploadFirmEvidence(firm.id, files);
    setUploaded(evidence);

    await setFirmVerification(firm.id, "verify", reason, evidence);

    resetUploader();
    onChanged();
  }

  async function reject(reason: string) {
    await setFirmVerification(firm.id, "reject", reason);
    onChanged();
  }

  async function withdraw(reason: string) {
    await setFirmVerification(firm.id, "unverify", reason);
    if (firm.status === "listed") {
      await setFirmStatus(firm.id, "draft", reason);
    }
    onChanged();
  }

  return (
    <li className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-foreground">{firm.name}</p>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
      </div>

      <p className="mt-1 text-sm text-muted">
        {stageOf(firm)} · {firm.staffCount} staff with access
      </p>

      {firm.practiceAreas.length > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">
          {firm.practiceAreas.join(", ")}
        </p>
      )}

      <footer className="mt-4 flex flex-col gap-4 border-t border-border pt-4">
        {needsVerification && (
          <div className="space-y-3">
            <FileUpload
              key={uploaderKey}
              variant="document"
              selectionOnly
              maxFiles={10}
              maxSizeInMB={10}
              allowedTypes={["application/pdf", "image/jpeg", "image/png"]}
              accept=".pdf,.jpg,.jpeg,.png"
              label="Verification evidence"
              description="Attach registration and practice-area documents (PDF or image)."
              onUploadComplete={(newFiles) => {
                setFiles((prev) => {
                  const known = new Set(prev);
                  return [...prev, ...newFiles.filter((f) => !known.has(f))];
                });

                setUploaded([]);
              }}
              onFileRemove={() => {
                setUploaded([]);
              }}
            />

            {uploaded.length > 0 && (
              <p className="text-xs text-muted">
                {uploaded.length} file{uploaded.length === 1 ? "" : "s"} already
                uploaded. Retrying verification will reuse them.
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <AskReason
                label="Verify firm"
                prompt={`Verify ${firm.name}? The evidence must support its registration and practice areas.`}
                placeholder="Describe what the evidence confirmed."
                confirmLabel="Verify"
                destructive={false}
                disabled={!hasEvidence}
                suggestions={[
                  "Registration and practice documents checked.",
                  "Evidence matches the practice areas listed.",
                ]}
                onConfirm={verify}
              />

              <AskReason
                label="Reject"
                prompt={`Reject verification for ${firm.name}?`}
                placeholder="Explain why the firm is rejected."
                confirmLabel="Reject"
                destructive
                suggestions={[
                  "Registration could not be confirmed.",
                  "Practice areas not supported by evidence.",
                ]}
                onConfirm={reject}
              />
            </div>
          </div>
        )}

        {/* …the rest of the footer is unchanged… */}
      </footer>
    </li>
  );
}

function CreateFirmForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [areas, setAreas] = useState<string[]>([]);
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleArea(area: string) {
    setAreas((current) =>
      current.includes(area)
        ? current.filter((a) => a !== area)
        : [...current, area],
    );
  }

  function reset() {
    setName("");
    setSlug("");
    setSlugEdited(false);
    setAreas([]);
    setCity("");
    setState("");
    setContactEmail("");
    setError(null);
  }

  async function create(reason: string) {
    setBusy(true);
    setError(null);
    try {
      await createFirm({
        name,
        slug: slug || slugify(name),
        practiceAreas: areas,
        city,
        state,
        contactEmail,
        reason,
      });
      reset();
      onCreated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create the firm.",
      );
      throw err;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Create a firm</h2>
        <p className="mt-0.5 text-xs text-muted">
          The firm starts as a draft and is not visible to anyone until it is
          verified and listed.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Firm name"
          required
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (!slugEdited) setSlug(slugify(e.target.value));
          }}
          inputClassName="px-3 py-2 text-sm"
        />
        <Field
          label="Web address (slug)"
          required
          value={slug}
          onChange={(e) => {
            setSlugEdited(true);
            setSlug(slugify(e.target.value));
          }}
          inputClassName="px-3 py-2 text-sm"
        />
        <Field
          label="City"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          inputClassName="px-3 py-2 text-sm"
        />
        <Field
          label="State"
          value={state}
          onChange={(e) => setState(e.target.value)}
          inputClassName="px-3 py-2 text-sm"
        />
        <Field
          label="Contact email (internal only)"
          type="email"
          value={contactEmail}
          onChange={(e) => setContactEmail(e.target.value)}
          inputClassName="px-3 py-2 text-sm"
        />
      </div>

      <fieldset>
        <legend className="text-xs font-medium text-foreground">
          Practice areas
        </legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {PRACTICE_AREAS.map((area) => (
            <Checkbox
              key={area}
              label={area}
              checked={areas.includes(area)}
              onChange={() => toggleArea(area)}
            />
          ))}
        </div>
      </fieldset>

      {error && <Alert>{error}</Alert>}

      <AskReason
        label="Create draft"
        prompt={
          name
            ? `Create a draft for ${name}? It won't appear in the directory until it is verified and listed.`
            : "Create a draft for this firm? It won't appear in the directory until it is verified and listed."
        }
        placeholder="Confirm verification and the reason for adding this firm."
        confirmLabel="Create draft"
        size="sm"
        variant="modal"
        disabled={busy || !name || !slug}
        suggestions={DRAFT_SUGGESTIONS}
        onConfirm={create}
      />
    </div>
  );
}
