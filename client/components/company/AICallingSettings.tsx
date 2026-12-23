"use client";

import { useEffect, useRef, useState } from "react";
import { LuBot } from "react-icons/lu";

import { createClient } from "@affilhomes/shared/supabase/client";
import { Badge, Button, Textarea } from "@affilhomes/shared/ui";
import { Skeleton } from "@affilhomes/shared/ui/Skeleton";
import { cn } from "@/lib/utils";
import { Toggle, Field as Input } from "@affilhomes/shared/ui";
import { AICallNumbers } from "./AICallNumbers";
import { PropertyOwnerType } from "@/types";
import { useAssistantConfig } from "@/hooks/useAssistantConfig";

type AssistantConfig = {
  assistant_name: string;
  greeting: string;
  auto_call: boolean;
};

const NAME_MAX = 40;
const GREETING_MAX = 280;

function FieldSkeleton({
  label,
  height = "h-9",
  multiline = false,
}: {
  label: string;
  height?: string;
  multiline?: boolean;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3 w-16" />
      </div>
      <Skeleton
        className={cn(height, "w-full rounded-lg", multiline && "h-18.5")}
      />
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
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Skeleton className="h-10 w-10 shrink-0 rounded-lg" />
          <div className="space-y-1.5">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-3.5 w-64 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-5 w-12 shrink-0 rounded-full" />
      </div>

      <div className="mt-6 space-y-5">
        <FieldSkeleton label="assistant name" />
        <FieldSkeleton label="opening line" multiline />

        <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3">
          <div className="min-w-0 space-y-1.5">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-52 max-w-full" />
          </div>
          <Skeleton className="h-6 w-11 shrink-0 rounded-full" />
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-32 rounded-full" />
      </div>
    </div>
  );
}

export function AICallingSettings({
  ownerType,
  ownerId,
  canEdit,
  canActivate,
}: {
  ownerType: PropertyOwnerType;
  ownerId: string;
  canEdit: boolean;
  canActivate: boolean;
}) {
  const [saved, setSaved] = useState<AssistantConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const baselineKey = useRef<string | null>(null);

  const { config, setConfig, loading } = useAssistantConfig(ownerType, ownerId);

  // Capture the loaded config as the baseline once per owner. Subsequent
  // edits to `config` won't reset `saved`, so `dirty` stays accurate.
  useEffect(() => {
    if (loading || !config) return;
    const key = `${ownerType}:${ownerId}`;
    if (baselineKey.current === key) return;
    baselineKey.current = key;
    setSaved(config);
  }, [loading, config, ownerType, ownerId]);

  // Reset baseline on owner change so stale "unsaved" state doesn't bleed
  // across different owners.
  useEffect(() => {
    baselineKey.current = null;
    setSaved(null);
  }, [ownerType, ownerId]);

  if (loading || !config) return <AssistantSettingsSkeleton />;

  // If the baseline hasn't been committed yet (one-render lag after load),
  // treat the loaded config as the baseline so we don't flash "Unsaved".
  const effectiveSaved = saved ?? config;
  const dirty = JSON.stringify(config) !== JSON.stringify(effectiveSaved);
  const nameValid = config.assistant_name.trim().length > 0;

  const save = async () => {
    if (!canEdit || !dirty || !nameValid || saving) return;
    setSaving(true);
    setStatus(null);

    // Persisted values: trim before sending so the DB and local state match.
    const next: AssistantConfig = {
      assistant_name: config.assistant_name.trim(),
      greeting: config.greeting.trim(),
      auto_call: canActivate ? config.auto_call : false,
    };

    const payload = {
      owner_type: ownerType,
      owner_id: ownerId,
      company_id: ownerType === "company" ? ownerId : null,
      ...next,
      updated_at: new Date().toISOString(),
    };

    const { error } = await createClient()
      .from("ai_assistant_configs")
      .upsert(payload, { onConflict: "owner_type,owner_id" });

    setSaving(false);

    if (error) {
      setStatus({ type: "error", text: "Couldn't save. Please try again." });
      return;
    }

    // Write the same trimmed object to both states so they never drift.
    setSaved(next);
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
              {canActivate
                ? "Your assistant can call new enquiries automatically."
                : "Set up your assistant now. Auto-calls turn on once your plan is active and your account is verified."}
            </p>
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
          <p className="mt-1 text-xs text-destructive">Name is required.</p>
        )}

        <Textarea
          label="Opening line"
          value={config.greeting}
          onChange={(value) =>
            setConfig({
              ...config,
              greeting: value.slice(0, GREETING_MAX),
            })
          }
          maxLength={GREETING_MAX}
          disabled={!canEdit}
          rows={3}
          placeholder="Hi, this is Ada calling about the property you enquired about…"
        />

        <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-background px-4 py-3">
          <div>
            <p className="text-sm font-medium text-foreground">
              Auto-call new enquiries
            </p>
            <p className="text-xs text-muted">
              {canActivate
                ? "Calls go out as soon as an enquiry is sent."
                : "Available once your plan is active."}
            </p>
          </div>
          <Toggle
            checked={config.auto_call}
            disabled={!canEdit || !canActivate}
            onChange={(checked) => setConfig({ ...config, auto_call: checked })}
            label="Auto-call new enquiries"
          />
        </div>
      </div>

      <div className="mt-6 border-t border-border pt-6">
        <AICallNumbers
          ownerType={ownerType}
          ownerId={ownerId}
          canEdit={canEdit}
        />{" "}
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
