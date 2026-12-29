"use client";

import { useEffect, useMemo, useState } from "react";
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
import { Callout } from "@affilhomes/shared/ui/Callout";
import { AssistantPreview } from "../ai/AssistantPreview";
import { AISelectedProperties } from "../ai/AISelectedProperties";
import Link from "next/link";

const GREETING_MAX = 280;
const GREETING_PLACEHOLDER =
  "Hello, I'm {name}, the {role}, calling on behalf of {company}.";

const TIER_RANK: Record<string, number> = {
  starter: 1,
  growth: 2,
  business: 3,
};
const TIER_LABEL: Record<string, string> = {
  starter: "Starter",
  growth: "Growth",
  business: "Business",
};

type AssistantName = {
  name: string;
  gender: string;
  min_tier: Tier;
  voice: string;
  sort_order: number;
};

// Adds the disclosure if the text doesn't already contain it.
// Matches the worker's build_intro, so the same words are used on calls.
function withDisclosure(text: string): string {
  if (!text) return text;
  return text.toLowerCase().includes("virtual assistant")
    ? text
    : `${text} ${AI_DISCLOSURE}`;
}

function explainSaveError(message: string): string {
  if (/needs the .* plan/i.test(message)) {
    return message.charAt(0).toUpperCase() + message.slice(1) + ".";
  }
  if (message.includes("ai_assistant_greeting_rules")) {
    return "The opening line must include \"I'm a virtual assistant\" and can't use urgency or guarantee wording.";
  }
  if (message.includes("ai_assistant_name_fk")) {
    return "That name isn't available. Pick another from the list.";
  }
  return "Couldn't save. Please try again.";
}

function FieldSkeleton() {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3 w-16" />
      </div>
      <Skeleton className="h-9 w-full rounded-lg" />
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
        <FieldSkeleton />
        <FieldSkeleton />
        <FieldSkeleton />
      </div>
    </div>
  );
}

export interface AICallingSettingsProps {
  ownerType: PropertyOwnerType;
  ownerId: string;
  /** Company name for companies, the agent's display name for agents. */
  ownerName: string;
  /** Tier of the active AI calling plan. */
  tier: Tier | null;
  /** Where to send owners to choose a plan. */
  plansHref?: string;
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
  canActivate,
  isOwner,
  plansHref,
}: AICallingSettingsProps) {
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [names, setNames] = useState<AssistantName[]>([]);

  const key = `${ownerType}:${ownerId}`;
  const [baseline, setBaseline] = useState<{
    key: string;
    value: AssistantConfig;
  } | null>(null);
  const settingsOwnerType = ownerType === "company" ? "company" : "profile";
  const hasPlan = tier !== null;
  const planTier: Tier = tier ?? "starter";
  const writable = canEdit && hasPlan;

  const [verifiedOnly, setVerifiedOnly] = useState<boolean | null>(null);
  const [verifiedSaving, setVerifiedSaving] = useState(false);
  const [verifiedError, setVerifiedError] = useState<string | null>(null);

  const { config, setConfig, loading } = useAssistantConfig(ownerType, ownerId);

  // Names from the table. Anyone can read it (RLS), so the page loads it directly.
  useEffect(() => {
    let cancelled = false;
    createClient()
      .from("assistant_names")
      .select("name, gender, min_tier, voice, sort_order")
      .order("sort_order")
      .then(({ data, error }) => {
        if (cancelled) return;
        if (!error && data) setNames(data as AssistantName[]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  useEffect(() => {
    if (loading || !config) return;
    setBaseline((prev) => (prev?.key === key ? prev : { key, value: config }));
  }, [loading, config, key]);

  const allowed = (n: AssistantName) =>
    (TIER_RANK[planTier] ?? 0) >= (TIER_RANK[n.min_tier] ?? 0);

  // Name the first allowed option falls back to at call time (matches the worker).
  const fallbackName = useMemo(
    () => names.find(allowed)?.name ?? "Ada",
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [names, tier],
  );

  const currentMeta = names.find((n) => n.name === config?.assistant_name);
  const savedNameLocked = !!currentMeta && !allowed(currentMeta);

  if (loading || !config) return <AssistantSettingsSkeleton />;

  const saved = baseline?.key === key ? baseline.value : null;
  const dirty =
    !!saved &&
    (config.assistant_name !== saved.assistant_name ||
      config.greeting !== saved.greeting ||
      config.auto_call !== saved.auto_call ||
      config.role !== saved.role);

  const canCustomIntro = planTier !== "starter";
  const roleLabel =
    ASSISTANT_ROLES.find((r) => r.value === (config.role ?? DEFAULT_ROLE))
      ?.label ?? "Assistant";
  const name = config.assistant_name.trim() || fallbackName;
  const roleText = roleLabel.toLowerCase();

  const fill = (text: string) =>
    text
      .replaceAll("{name}", name)
      .replaceAll("{role}", roleText)
      .replaceAll("{company}", ownerName);

  // Same default intro the worker uses, so the preview matches the call.
  const defaultIntro =
    ownerType === "company"
      ? `Hello, I'm ${name}, the ${roleText}, calling on behalf of ${ownerName}. ${AI_DISCLOSURE}`
      : `Hello, I'm ${name}, the ${roleText}, calling about this property. ${AI_DISCLOSURE}`;

  const customText = canCustomIntro ? config.greeting.trim() : "";
  const preview = customText ? withDisclosure(fill(customText)) : defaultIntro;

  const verificationNote =
    ownerType === "company"
      ? "Verify your company to turn on auto-calls."
      : "Verify your agent account and email to turn on auto-calls.";

  const nameOptions =
    names.length > 0
      ? names.map((n) => ({
          value: n.name,
          label: allowed(n)
            ? n.name
            : `${n.name} (${TIER_LABEL[n.min_tier]} plan)`,
        }))
      : [{ value: config.assistant_name, label: config.assistant_name }];

  const chooseName = (value: string) => {
    const meta = names.find((n) => n.name === value);
    if (meta && !allowed(meta)) {
      setStatus({
        type: "error",
        text: `${meta.name} needs the ${TIER_LABEL[meta.min_tier]} plan.`,
      });
      return;
    }
    setStatus(null);
    setConfig({ ...config, assistant_name: value });
  };

  const save = async () => {
    if (!writable || !dirty || saving) return;

    const greeting = canCustomIntro
      ? withDisclosure(config.greeting.trim())
      : "";

    if (greeting.length > GREETING_MAX) {
      setStatus({
        type: "error",
        text: `The opening line is too long once the disclosure is added. Keep it under ${GREETING_MAX} characters.`,
      });
      return;
    }

    setSaving(true);
    setStatus(null);

    const next: AssistantConfig = {
      assistant_name: config.assistant_name,
      role: config.role ?? DEFAULT_ROLE,
      greeting,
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
      setStatus({ type: "error", text: explainSaveError(error.message ?? "") });
      return;
    }

    setBaseline({ key, value: next });
    setConfig(next);
    setStatus({ type: "ok", text: "Saved." });
  };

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

  return (
    <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      {/* Header */}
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
            {hasPlan && !canActivate && (
              <p className="mt-1 text-xs text-muted">{verificationNote}</p>
            )}
          </div>
        </div>
        <Badge variant="secondary">
          {!hasPlan ? "Off" : canActivate ? "Live" : "Draft"}
        </Badge>
      </div>

      {/* No plan notice */}
      {!hasPlan && (
        <div className="mt-5 rounded-xl border border-border bg-background px-4 py-3">
          <p className="text-sm font-medium text-foreground">
            AI calling isn't on for this account
          </p>
          <p className="mt-1 text-xs text-muted">
            Choose a plan to set up your assistant and turn on calls. You can
            preview how it sounds below.
          </p>
          {plansHref && (
            <Link
              href={plansHref}
              className="mt-2 inline-block text-xs font-medium text-primary underline"
            >
              View AI calling plans
            </Link>
          )}
        </div>
      )}

      <div className="mt-6 space-y-6">
        {/* Identity */}
        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Identity
          </h3>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted">
              Assistant name
            </label>
            <Select
              options={nameOptions}
              value={config.assistant_name}
              onChange={chooseName}
              aria-label="Assistant name"
              disabled={!writable}
            />
            {savedNameLocked && currentMeta && (
              <p className="mt-2 rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted">
                {currentMeta.name} needs the {TIER_LABEL[currentMeta.min_tier]}{" "}
                plan. Calls use{" "}
                <span className="text-foreground">{fallbackName}</span> until
                you pick another name.
              </p>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted">
              Role
            </label>
            <Select
              options={ASSISTANT_ROLES}
              value={config.role ?? DEFAULT_ROLE}
              onChange={(value) => setConfig({ ...config, role: value })}
              aria-label="Assistant role"
              disabled={!writable}
            />
          </div>
        </section>

        {/* Opening line */}
        <section className="space-y-3">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Opening line
            </h3>
            <p className="mt-1 text-xs text-muted">
              Always included:{" "}
              <span className="text-foreground">{AI_DISCLOSURE}</span>
            </p>
          </div>

          {canCustomIntro ? (
            <Textarea
              label="Your opening line"
              value={config.greeting}
              onChange={(value) =>
                setConfig({
                  ...config,
                  greeting: value.slice(0, GREETING_MAX),
                })
              }
              maxLength={GREETING_MAX}
              disabled={!writable}
              rows={3}
              placeholder={GREETING_PLACEHOLDER}
              description="{name}, {role} and {company} are filled in for you. Leave empty to use the standard opening line."
            />
          ) : (
            <p className="rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted">
              Starter uses the standard opening line. Growth and Business can
              write their own.
            </p>
          )}

          <AssistantPreview
            assistantName={name}
            text={preview}
            showAudio={ownerType === "company" && !customText}
            requiredPlanLabel={
              currentMeta && !allowed(currentMeta)
                ? TIER_LABEL[currentMeta.min_tier]
                : undefined
            }
          />
        </section>

        {/* Properties */}
        {hasPlan ? (
          <AISelectedProperties
            ownerType={ownerType}
            ownerId={ownerId}
            tier={planTier}
            canEdit={writable}
          />
        ) : (
          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
            <p className="text-sm font-medium text-foreground">
              Properties the assistant can discuss
            </p>
            <p className="mt-1 text-xs text-muted">
              Available on Growth and Business.
            </p>
          </div>
        )}

        {/* Calling */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Calling
          </h3>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3">
            <div>
              <p className="text-sm font-medium text-foreground">
                Auto-call new enquiries
              </p>
              <p className="text-xs text-muted">
                {!hasPlan
                  ? "Choose a plan to turn this on."
                  : canActivate
                    ? "Calls go out as soon as an enquiry is sent."
                    : "Available once your plan is active and verified."}
              </p>
            </div>
            <Toggle
              checked={config.auto_call}
              disabled={!writable || !canActivate}
              onChange={(checked) =>
                setConfig({ ...config, auto_call: checked })
              }
              label="Auto-call new enquiries"
            />
          </div>

          {hasPlan && isOwner && (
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
        </section>

        {/* Call numbers */}
        {hasPlan && (
          <section className="border-t border-border pt-6">
            <AICallNumbers
              ownerType={ownerType}
              ownerId={ownerId}
              canEdit={writable}
            />
          </section>
        )}
      </div>

      {/* Footer: one status line, one action */}
      <div className="mt-6 flex items-center justify-between gap-3 border-t border-border pt-4">
        <p
          role="status"
          aria-live="polite"
          className={cn(
            "text-xs",
            status?.type === "error" ? "text-destructive" : "text-muted",
          )}
        >
          {status?.text ?? (dirty ? "Unsaved changes" : "")}
        </p>

        {writable ? (
          <Button
            size="sm"
            onClick={save}
            disabled={!dirty || saving}
            isLoading={saving}
          >
            Save changes
          </Button>
        ) : !hasPlan ? (
          <Link
            href={plansHref ?? "#"}
            className="text-xs font-medium text-primary underline"
          >
            Choose a plan to edit
          </Link>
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
