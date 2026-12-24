"use client";

import { useEffect, useState } from "react";
import { LuBot } from "react-icons/lu";

import { createClient } from "@affilhomes/shared/supabase/client";
import {
  Badge,
  Button,
  Textarea,
  Toggle,
  Field as Input,
} from "@affilhomes/shared/ui";
import Select from "@affilhomes/shared/ui/Select";
import { Skeleton } from "@affilhomes/shared/ui/Skeleton";
// Adjust the path to wherever the shared tier module lives.
import { cn } from "@/lib/utils";
import { PropertyOwnerType } from "@/types";
import {
  ASSISTANT_ROLES,
  AssistantConfig,
  DEFAULT_ROLE,
  useAssistantConfig,
} from "@/hooks/useAssistantConfig";
import { AICallNumbers } from "./AICallNumbers";
import { AI_DISCLOSURE, Tier } from "@/lib/ai-tiers";

const NAME_MAX = 40;
const GREETING_MAX = 280;
const DEFAULT_GREETING =
  "I'm following up on the property you showed interest in.";



function FieldSkeleton({ label }: { label: string }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3 w-16" />
      </div>
      <Skeleton className="h-9 w-full rounded-lg" />
      <span className="sr-only">Loading {label}</span>
    </div>
  );
}

function AssistantSettingsSkeleton() {
  return (
    <div
      className="rounded-2xl border border-border bg-card p-5 shadow-sm"
      aria-busy="true"
      aria-label="Loading assistant settings"
    >
      <div className="flex items-start gap-3">
        <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-3.5 w-64 max-w-full" />
        </div>
      </div>
      <div className="mt-6 space-y-5">
        <FieldSkeleton label="assistant name" />
        <FieldSkeleton label="role" />
        <FieldSkeleton label="opening line" />
      </div>
    </div>
  );
}

export interface AICallingSettingsProps {
  ownerType: PropertyOwnerType;
  ownerId: string;
  /** Company name for companies, the agent's display name for agents. */
  ownerName: string;
  /** Tier of the active AI calling plan. Drives what can be customised. */
  tier: Tier;
  /** Decided by the parent from permissions. The database is the real gate. */
  canEdit: boolean;
  /** Plan is active and the account is verified. */
  canActivate: boolean;
  /** Only the owner can change the verified-number rule. */
  isOwner: boolean;
}

export function AICallingSettings({
  ownerType,
  ownerId,
  ownerName,
  tier,
  canEdit,
  canActivate,isOwner
}: AICallingSettingsProps) {
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  // Baseline is keyed to the owner, so switching owners can't reuse a stale one.
  const key = `${ownerType}:${ownerId}`;
  const [baseline, setBaseline] = useState<{
    key: string;
    value: AssistantConfig;
  } | null>(null);
  const settingsOwnerType = ownerType === "company" ? "company" : "profile";

  const [verifiedOnly, setVerifiedOnly] = useState<boolean | null>(null);
  const [verifiedSaving, setVerifiedSaving] = useState(false);
  const [verifiedError, setVerifiedError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    let cancelled = false;

    createClient()
      .rpc("get_verified_phone_only", {
        _owner_type: settingsOwnerType,
        _owner_id: ownerId,
      })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setVerifiedError("Couldn't load this setting.");
        } else {
          setVerifiedOnly(!!data);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOwner, settingsOwnerType, ownerId]);

  const toggleVerifiedOnly = async (next: boolean) => {
    if (!isOwner || verifiedOnly === null || verifiedSaving) return;

    const previous = verifiedOnly;
    setVerifiedOnly(next);
    setVerifiedSaving(true);
    setVerifiedError(null);

    const { error } = await createClient().rpc("set_verified_phone_only", {
      _owner_type: settingsOwnerType,
      _owner_id: ownerId,
      _value: next,
    });

    setVerifiedSaving(false);

    if (error) {
      setVerifiedOnly(previous);
      setVerifiedError(
        error.code === "42501"
          ? "Only the owner can change this."
          : "Couldn't save. Please try again.",
      );
    }
  };

  const { config, setConfig, loading } = useAssistantConfig(ownerType, ownerId);

  useEffect(() => {
    if (loading || !config) return;
    setBaseline((prev) => (prev?.key === key ? prev : { key, value: config }));
  }, [loading, config, key]);

  if (loading || !config) return <AssistantSettingsSkeleton />;

  const saved = baseline?.key === key ? baseline.value : null;
  const dirty =
    !!saved &&
    (config.assistant_name !== saved.assistant_name ||
      config.greeting !== saved.greeting ||
      config.auto_call !== saved.auto_call ||
      config.role !== saved.role);

  const nameValid = config.assistant_name.trim().length > 0;
  const canCustomIntro = tier !== "starter";
  const roleLabel =
    ASSISTANT_ROLES.find((r) => r.value === (config.role ?? DEFAULT_ROLE))
      ?.label ?? "Assistant";

  const openingLine = canCustomIntro
    ? config.greeting.trim() || DEFAULT_GREETING
    : DEFAULT_GREETING;

  // What the buyer hears first. Disclosure always comes right after the intro.
  const preview = `Hello, I'm ${config.assistant_name.trim() || "your assistant"}, the ${roleLabel.toLowerCase()}, calling on behalf of ${ownerName}. ${AI_DISCLOSURE} ${openingLine}`;

  const verificationNote =
    ownerType === "company"
      ? "Verify your company to turn on auto-calls."
      : "Verify your agent account and email to turn on auto-calls.";

  const save = async () => {
    if (!canEdit || !dirty || !nameValid || saving) return;
    setSaving(true);
    setStatus(null);

    const next: AssistantConfig = {
      assistant_name: config.assistant_name.trim(),
      role: config.role ?? DEFAULT_ROLE,
      greeting: canCustomIntro ? config.greeting.trim() : DEFAULT_GREETING,
      auto_call: canActivate ? config.auto_call : false,
    };

    const { error } = await createClient()
      .from("ai_assistant_configs")
      .upsert(
        {
          owner_type: ownerType,
          owner_id: ownerId,
          company_id: ownerType === "company" ? ownerId : null,
          ...next,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "owner_type,owner_id" },
      );

    setSaving(false);

    if (error) {
      setStatus({ type: "error", text: "Couldn't save. Please try again." });
      return;
    }

    // Same trimmed object for both states, so they can't drift.
    setBaseline({ key, value: next });
    setConfig(next);
    setStatus({ type: "ok", text: "Saved." });
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <LuBot className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold">Assistant</h2>
            <p className="mt-1 text-sm text-muted">
              Calling on behalf of{" "}
              <span className="font-medium text-foreground">{ownerName}</span>
            </p>
            {!canActivate && (
              <p className="mt-1 text-xs text-muted">{verificationNote}</p>
            )}
          </div>
        </div>
        <Badge variant="secondary">{canActivate ? "Live" : "Draft"}</Badge>
      </div>

      <div className="mt-6 space-y-5">
        <Input
          label="Assistant name"
          hint={`${NAME_MAX} characters max`}
          value={config.assistant_name}
          onChange={(e) =>
            setConfig({
              ...config,
              assistant_name: e.target.value.slice(0, NAME_MAX),
            })
          }
          disabled={!canEdit}
        />
        {!nameValid && (
          <p className="-mt-3 text-xs text-destructive">Name is required.</p>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-muted">
            Role
          </label>
          <Select
            options={ASSISTANT_ROLES}
            value={config.role ?? DEFAULT_ROLE}
            onChange={(value) => setConfig({ ...config, role: value })}
            aria-label="Assistant role"
            disabled={!canEdit}
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted">
            Opening line
          </p>
          <p className="mb-2 rounded-lg bg-background px-3 py-2 text-xs text-muted">
            Always included:{" "}
            <span className="text-foreground">{AI_DISCLOSURE}</span>
          </p>

          {canCustomIntro ? (
            <Textarea
              label="Your opening line"
              value={config.greeting}
              onChange={(value) =>
                setConfig({ ...config, greeting: value.slice(0, GREETING_MAX) })
              }
              maxLength={GREETING_MAX}
              disabled={!canEdit}
              rows={3}
              placeholder={DEFAULT_GREETING}
            />
          ) : (
            <p className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted">
              Starter uses the standard opening line. Growth and Business can
              write their own.
            </p>
          )}

          <div className="mt-3 rounded-xl border border-border bg-background px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              What the buyer hears
            </p>
            <p className="mt-1 text-sm text-foreground">{preview}</p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3">
          <div>
            <p className="text-sm font-medium text-foreground">
              Auto-call new enquiries
            </p>
            <p className="text-xs text-muted">
              {canActivate
                ? "Calls go out as soon as an enquiry is sent."
                : "Available once your plan is active and verified."}
            </p>
          </div>
          <Toggle
            checked={config.auto_call}
            disabled={!canEdit || !canActivate}
            onChange={(checked) => setConfig({ ...config, auto_call: checked })}
            label="Auto-call new enquiries"
          />
        </div>

        {isOwner && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">
                Only call verified numbers
              </p>
              <p className="text-xs text-muted">
                When on, the assistant only calls buyers whose phone number is
                verified. Off by default, so buyers aren't asked to verify.
              </p>
              {verifiedError && (
                <p role="alert" className="mt-1 text-xs text-destructive">
                  {verifiedError}
                </p>
              )}
            </div>
            <Toggle
              checked={!!verifiedOnly}
              disabled={verifiedOnly === null || verifiedSaving}
              onChange={toggleVerifiedOnly}
              label="Only call verified numbers"
            />
          </div>
        )}
      </div>

      <div className="mt-6 border-t border-border pt-6">
        <AICallNumbers
          ownerType={ownerType}
          ownerId={ownerId}
          canEdit={canEdit}
        />
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <p
          role="status"
          className={cn(
            "text-xs",
            status?.type === "error" ? "text-destructive" : "text-muted",
          )}
        >
          {status?.text ?? (dirty ? "Unsaved changes" : "")}
        </p>

        {canEdit ? (
          <Button
            size="sm"
            onClick={save}
            disabled={!dirty || !nameValid || saving}
            isLoading={saving}
          >
            Save changes
          </Button>
        ) : (
          <p className="text-xs text-muted">
            Only{" "}
            {ownerType === "company" ? "company admins" : "the account owner"}{" "}
            can edit this
          </p>
        )}
      </div>
    </div>
  );
}
