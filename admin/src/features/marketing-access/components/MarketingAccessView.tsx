"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LuMail, LuUser } from "react-icons/lu";
import { Alert } from "@affilhomes/shared/ui/Alert";
import {
  AskReason,
  Empty,
  ReloadButton,
  StatusPill,
} from "@/components/ui/ReviewActions";
import { useAdminList } from "@/hooks/useAdminList";
import {
  inviteFirmMarketingUser,
  inviteMarketingUser,
  revokeMarketingInviteAndAccount,
} from "../actions";
import {
  fetchFirmOptions,
  fetchMarketingAccess,
  revokeMarketingGrant,
  type FirmOption,
  type MarketingRole,
  type MarketingRow,
} from "../api";
import { Button, Field, Textarea } from "@affilhomes/shared/ui";
import Select from "@affilhomes/shared/ui/Select";
import { Callout } from "@affilhomes/shared/ui/Callout";

type Tone = "neutral" | "success" | "warning" | "danger";

const ROLE_LABEL: Record<MarketingRole, string> = {
  partner: "Partner",
  management: "Management",
  firm: "Firm",
};

const STATUS: Record<MarketingRow["status"], { label: string; tone: Tone }> = {
  pending: { label: "Invite sent", tone: "warning" },
  expired: { label: "Invite expired", tone: "danger" },
  active: { label: "Active", tone: "success" },
};

const REVOKE_INVITE_SUGGESTIONS = [
  "Invite sent to the wrong address.",
  "No longer needed.",
];

const REMOVE_ACCESS_SUGGESTIONS = [
  "Left the partnership.",
  "Access no longer required.",
  "Left the firm.",
];

export function MarketingAccessView() {
  const { rows, error, reload, loading } = useAdminList<MarketingRow>(
    fetchMarketingAccess,
    [],
  );

  const invites = rows?.filter((r) => r.kind === "invite") ?? [];
  const grants = rows?.filter((r) => r.kind === "grant") ?? [];

  return (
    <section className="space-y-8" aria-label="Marketing access">
      <InviteForm onInvited={reload} />

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-foreground">Access</h2>
        <ReloadButton reload={reload} loading={loading} />
      </div>

      {error && <Alert onRetry={reload}>{error}</Alert>}

      {!rows && !error && <p className="text-sm text-muted">Loading…</p>}

      {rows && (
        <>
          <Group title="Pending invites">
            {invites.length === 0 ? (
              <Empty
                title="No pending invites"
                message="Invites you send will appear here until they're accepted."
              />
            ) : (
              invites.map((row) => (
                <AccessCard
                  key={row.id}
                  row={row}
                  action={{
                    label: "Revoke invite",
                    prompt: `Why is the invite to ${row.email} being cancelled?`,
                    confirmLabel: "Revoke",
                    suggestions: REVOKE_INVITE_SUGGESTIONS,
                    onConfirm: async (reason) => {
                      const res = await revokeMarketingInviteAndAccount(
                        row.id,
                        row.email,
                        reason,
                      );
                      if (!res.ok) throw new Error(res.error);
                    },
                  }}
                  onChanged={reload}
                />
              ))
            )}
          </Group>

          <Group title="Active access">
            {grants.length === 0 ? (
              <Empty
                title="No one has access yet"
                message="Invited partners, management and firm staff appear here once they accept."
              />
            ) : (
              grants.map((row) => (
                <AccessCard
                  key={row.id}
                  row={row}
                  action={{
                    label: "Remove access",
                    prompt: `Why is ${row.name || row.email} losing marketing access?`,
                    confirmLabel: "Remove",
                    suggestions: REMOVE_ACCESS_SUGGESTIONS,
                    onConfirm: (reason) => revokeMarketingGrant(row.id, reason),
                  }}
                  onChanged={reload}
                />
              ))
            )}
          </Group>
        </>
      )}
    </section>
  );
}

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </h3>
      <ul className="space-y-3">{children}</ul>
    </div>
  );
}

type Action = {
  label: string;
  prompt: string;
  confirmLabel: string;
  suggestions: string[];
  onConfirm: (reason: string) => Promise<void>;
};

function AccessCard({
  row,
  action,
  onChanged,
}: {
  row: MarketingRow;
  action: Action;
  onChanged: () => void;
}) {
  const status = STATUS[row.status];
  const sent = new Date(row.createdAt).toLocaleDateString();
  const expires =
    row.expiresAt && row.kind === "invite"
      ? new Date(row.expiresAt).toLocaleDateString()
      : null;

  return (
    <li className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted/30 text-muted"
        >
          <LuUser size={18} />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-semibold text-foreground">
              {row.name || row.email}
            </p>
            <StatusPill tone={status.tone}>{status.label}</StatusPill>
            <StatusPill tone="neutral">{ROLE_LABEL[row.role]}</StatusPill>
          </div>
          {row.firmName && (
            <p className="text-sm text-foreground">{row.firmName}</p>
          )}
          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
            <LuMail size={12} aria-hidden="true" />
            {row.email}
          </p>
          <p className="text-xs text-muted-foreground">
            {row.kind === "invite" ? "Invited" : "Granted"} {sent}
            {expires && ` · expires ${expires}`}
          </p>
        </div>
      </div>

      <footer className="mt-4 border-t border-border pt-4">
        <AskReason
          label={action.label}
          prompt={action.prompt}
          placeholder="Explain why this is being removed."
          confirmLabel={action.confirmLabel}
          destructive
          suggestions={action.suggestions}
          onConfirm={async (reason) => {
            await action.onConfirm(reason);
            onChanged();
          }}
        />
      </footer>
    </li>
  );
}

function InviteForm({ onInvited }: { onInvited: () => void }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MarketingRole>("partner");
  const [firmId, setFirmId] = useState("");
  const [firms, setFirms] = useState<FirmOption[] | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  // Load firms only when the firm role is chosen, so the form stays quick otherwise.
  useEffect(() => {
    if (role !== "firm" || firms !== null) return;
    fetchFirmOptions()
      .then(setFirms)
      .catch(() => setError("Couldn't load firms. Please refresh."));
  }, [role, firms]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSentTo(null);

    const fd = new FormData();
    fd.set("email", email);
    fd.set("reason", reason);

    const res =
      role === "firm"
        ? await (fd.set("firmId", firmId), inviteFirmMarketingUser(fd))
        : await (fd.set("role", role), inviteMarketingUser(fd));

    setBusy(false);

    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSentTo(email);
    setEmail("");
    setReason("");
    setFirmId("");
    onInvited();
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
    >
      <div>
        <h2 className="text-sm font-semibold text-foreground">
          Invite someone
        </h2>
        <p className="mt-0.5 text-xs text-muted">
          Only for people who don't have an Affilhomes account yet.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Email"
          type="email"
          placeholder="jane-doe@example.com"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          inputClassName="px-3 py-2 text-sm"
        />
        <Select
          options={[
            { label: "Partner", value: "partner" },
            { label: "Management", value: "management" },
            { label: "Firm staff", value: "firm" },
          ]}
          value={role}
          onChange={(value) => setRole(value as MarketingRole)}
          label="Role"
          className="px-3 py-2 text-sm"
        />
      </div>

      {role === "firm" && (
        <Select
          options={[
            { label: firms ? "Choose a firm" : "Loading firms…", value: "" },
            ...(firms ?? []).map((f) => ({ label: f.name, value: f.id })),
          ]}
          value={firmId}
          onChange={(value) => setFirmId(value)}
          label="Firm"
          className="px-3 py-2 text-sm"
        />
      )}

      <Textarea
        required
        rows={2}
        value={reason}
        onChange={(value) => setReason(value)}
        placeholder="Why this person needs access."
        label="Reason"
        textareaClassname="px-3 py-2 text-sm"
      />

      {error && <Alert>{error}</Alert>}
      {sentTo && (
        <Callout open={sentTo !== null} variant="success">
          Invite sent to {sentTo}.
        </Callout>
      )}
      <Button
        loadingText="Sending..."
        type="submit"
        disabled={busy || (role === "firm" && !firmId)}
        isLoading={busy}
        size="sm"
      >
        Send Invite
      </Button>
    </form>
  );
}
