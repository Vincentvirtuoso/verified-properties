"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LuBookOpen,
  LuCheck,
  LuFileSpreadsheet,
  LuFileText,
  LuImage,
  LuSparkles,
  LuTrash2,
  LuUpload,
  LuX,
} from "react-icons/lu";

import { createClient } from "@affilhomes/shared/supabase/client";
import { Button, Spinner } from "@affilhomes/shared/ui";
import { cn } from "@/lib/utils";
import { PropertyOwnerType } from "@/types";

type DocStatus =
  | "uploaded"
  | "extracting"
  | "pending_review"
  | "approved"
  | "rejected"
  | "failed"
  | "asset";

type DocRow = {
  id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  storage_path: string;
  status: DocStatus;
  rejection_reason: string | null;
  created_at: string;
};

const ALLOWED_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
];

const STATUS: Record<DocStatus, { label: string; className: string }> = {
  uploaded: { label: "Uploaded", className: "bg-muted/30 text-muted" },
  extracting: { label: "Reading…", className: "bg-info/10 text-info" },
  pending_review: {
    label: "Awaiting review",
    className: "bg-warning/10 text-warning",
  },
  approved: { label: "In use", className: "bg-success/10 text-success" },
  rejected: {
    label: "Rejected",
    className: "bg-destructive/10 text-destructive",
  },
  failed: {
    label: "Couldn't read",
    className: "bg-destructive/10 text-destructive",
  },
  asset: { label: "Stored only", className: "bg-muted/30 text-muted" },
};

const MB = 1024 * 1024;

export function DocumentsPanel() {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="p-6 sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/15 bg-primary/5 text-primary">
            <LuFileText className="h-7 w-7" />
            <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground">
              <LuSparkles className="h-3 w-3" />
            </span>
          </div>

          <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-primary/15 bg-primary/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            Coming soon
          </span>

          <h2 className="mt-3 text-lg font-semibold tracking-tight text-foreground">
            Give your AI assistant more to work with.
          </h2>

          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
            Soon, you'll be able to upload brochures, price lists, company
            policies and other documents, giving your AI assistant the knowledge
            it needs to provide more informed answers to enquiries.
          </p>

          <div className="mt-6 grid w-full max-w-lg grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { icon: LuFileText, label: "Brochures" },
              { icon: LuFileSpreadsheet, label: "Price lists" },
              { icon: LuBookOpen, label: "Guidelines" },
              { icon: LuImage, label: "Media" },
            ].map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex flex-col items-center gap-2 rounded-xl border border-border bg-background px-3 py-4"
              >
                <Icon className="h-5 w-5 text-muted" />
                <span className="text-xs font-medium text-foreground">
                  {label}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-5 text-xs text-muted">
            Your documents. Your knowledge. Smarter conversations.
          </p>
        </div>
      </div>
    </section>
  );
}
