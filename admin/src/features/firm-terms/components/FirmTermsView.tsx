"use client";

import { useState } from "react";
import { Alert } from "@affilhomes/shared/ui/Alert";
import { Callout } from "@affilhomes/shared/ui/Callout";
import { Field, RadioGroup, Textarea } from "@affilhomes/shared/ui";
import {
  AskReason,
  Empty,
  ReloadButton,
  StatusPill,
} from "@/components/ui/ReviewActions";
import { useAdminList } from "@/hooks/useAdminList";
import {
  createFirmTerms,
  fetchFirmTerms,
  publishFirmTerms,
  type FirmTermsRow,
  type TermsChangeType,
} from "../api";

const STATUS_LABEL = {
  draft: { label: "Draft", tone: "neutral" },
  published: { label: "Published", tone: "success" },
  retired: { label: "Retired", tone: "neutral" },
} as const;

const CHANGE_LABEL: Record<TermsChangeType, { label: string; help: string }> = {
  minor: {
    label: "Minor",
    help: "Wording only. Nothing a firm agrees to changes. Listed firms stay listed.",
  },
  material: {
    label: "Material",
    help: "Changes what a firm agrees to (fee, buyer consent, obligations). Every firm must accept again, and listed firms are taken off the directory until they do.",
  },
};

// One paragraph per line. Blank lines are dropped.
function toParagraphs(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export function FirmTermsView() {
  const { rows, error, reload, loading } = useAdminList<FirmTermsRow>(
    fetchFirmTerms,
    [],
  );
  const [notice, setNotice] = useState<string | null>(null);

  const published = rows?.find((r) => r.status === "published") ?? null;
  const drafts = rows?.filter((r) => r.status === "draft") ?? [];
  const history = rows?.filter((r) => r.status === "retired") ?? [];

  return (
    <section className="space-y-8" aria-label="Firm terms">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">Firm terms</h2>
        <ReloadButton reload={reload} loading={loading} />
      </div>

      {notice && (
        <Callout open variant="success">
          {notice}
        </Callout>
      )}
      {error && <Alert onRetry={reload}>{error}</Alert>}
      {!rows && !error && <p className="text-sm text-muted">Loading…</p>}

      {rows && (
        <>
          <CurrentVersion published={published} />
          <NewDraftForm onCreated={reload} />

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Drafts
            </h3>
            {drafts.length === 0 ? (
              <Empty
                title="No drafts"
                message="A new version appears here until it is published."
              />
            ) : (
              <ul className="space-y-3">
                {drafts.map((draft) => (
                  <VersionCard
                    key={draft.id}
                    row={draft}
                    onPublished={(paused) => {
                      setNotice(
                        publishedNotice(
                          draft.version,
                          draft.changeType,
                          paused,
                        ),
                      );
                      reload();
                    }}
                  />
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Previous versions
            </h3>
            {history.length === 0 ? (
              <Empty
                title="No previous versions"
                message="Retired versions are kept here for the record."
              />
            ) : (
              <ul className="space-y-3">
                {history.map((row) => (
                  <VersionCard key={row.id} row={row} onPublished={() => {}} />
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function publishedNotice(
  version: string,
  changeType: TermsChangeType,
  paused: number,
): string {
  if (changeType === "minor") {
    return `${version} published. Listed firms stay listed.`;
  }
  if (paused === 0) {
    return `${version} published. No listed firms were affected. Firms must accept before they can be listed.`;
  }
  return `${version} published. ${paused} listed ${paused === 1 ? "firm has" : "firms have"} been taken off the directory until ${paused === 1 ? "it accepts" : "they accept"} this version.`;
}

function CurrentVersion({ published }: { published: FirmTermsRow | null }) {
  if (!published) {
    return (
      <Empty
        title="No published terms"
        message="Firms cannot accept terms, so they cannot be listed, until a version is published."
      />
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-foreground">
          Current version: {published.version}
        </p>
        <StatusPill tone="success">Published</StatusPill>
        <StatusPill tone="neutral">
          {CHANGE_LABEL[published.changeType].label}
        </StatusPill>
      </div>
      <p className="mt-1 text-xs text-muted">
        Published{" "}
        {published.publishedAt
          ? new Date(published.publishedAt).toLocaleDateString()
          : ""}
      </p>
      <div className="mt-4 space-y-2 text-sm leading-6 text-muted">
        {published.body.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    </div>
  );
}

function VersionCard({
  row,
  onPublished,
}: {
  row: FirmTermsRow;
  onPublished: (paused: number) => void;
}) {
  const status = STATUS_LABEL[row.status];
  const change = CHANGE_LABEL[row.changeType];

  return (
    <li className="list-none rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-foreground">{row.version}</p>
        <StatusPill tone={status.tone}>{status.label}</StatusPill>
        <StatusPill tone="neutral">{change.label}</StatusPill>
      </div>
      <p className="mt-1 text-xs text-muted">{row.body.length} paragraphs</p>

      {row.status === "draft" && (
        <footer className="mt-4 border-t border-border pt-4">
          <AskReason
            label="Publish version"
            prompt={
              row.changeType === "material"
                ? `Publish ${row.version} as a material change? Every firm must accept it again, and listed firms will be taken off the directory until they do. Confirm the CEO and counsel have approved the wording.`
                : `Publish ${row.version} as a minor change? Listed firms stay listed. Confirm the CEO and counsel have approved the wording.`
            }
            placeholder="Confirm approval, and who approved it."
            confirmLabel="Publish"
            destructive={row.changeType === "material"}
            suggestions={[
              "Approved by the CEO and counsel.",
              "Approved by the CEO following counsel review.",
            ]}
            onConfirm={async (reason) => {
              const paused = await publishFirmTerms(row.id, reason);
              onPublished(paused);
            }}
          />
        </footer>
      )}
    </li>
  );
}

function NewDraftForm({ onCreated }: { onCreated: () => void }) {
  const [version, setVersion] = useState("");
  const [changeType, setChangeType] = useState<TermsChangeType>("material");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const body = toParagraphs(text);

  async function create(reason: string) {
    setBusy(true);
    setError(null);
    try {
      await createFirmTerms(version.trim(), body, changeType, reason);
      setVersion("");
      setText("");
      setChangeType("material");
      onCreated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save the draft.",
      );
      throw err;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div>
        <h2 className="text-sm font-semibold text-foreground">New version</h2>
        <p className="mt-0.5 text-xs text-muted">
          Saved as a draft. Firms see nothing until it is published.
        </p>
      </div>

      <Field
        label="Version label"
        value={version}
        onChange={(e) => setVersion(e.target.value)}
        placeholder="e.g. 2026-12-10"
        inputClassName="px-3 py-2 text-sm"
      />

      <RadioGroup
        name="change-type"
        options={(Object.keys(CHANGE_LABEL) as TermsChangeType[]).map((type) => ({
          value: type,
          label: CHANGE_LABEL[type].label,
          description: CHANGE_LABEL[type].help,
        }))}
        value={changeType}
        onChange={function (value: string): void {
          setChangeType(value as TermsChangeType);
        }}
        label="Type of change"
      />


      <Textarea
        rows={10}
        value={text}
        onChange={(value) => setText(value)}
        placeholder={"One paragraph per line.\nBlank lines are ignored."}
        label="Terms"
        textareaClassname="px-3 py-2 text-sm"
      />

      {error && <Alert>{error}</Alert>}

      <AskReason
        label="Save draft"
        prompt={`Save ${version.trim() || "this version"} as a ${changeType} change? It will not be visible to firms until it is published.`}
        placeholder="Describe what changed, or the approval it relies on."
        confirmLabel="Save draft"
        size="sm"
        variant="modal"
        disabled={busy || !version.trim() || body.length === 0}
        suggestions={[
          "New version drafted for CEO and counsel review.",
          "Updated following counsel review.",
        ]}
        onConfirm={create}
      />
    </div>
  );
}
