"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@affilhomes/shared/ui/Button";
import { AppealForm } from "./AppealForm";

export function AppealSection({
  open,
  busy,
  label,
  onSubmit,
}: {
  open: boolean;
  busy: boolean;
  label: string;
  onSubmit: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);

  return (
    <div className="space-y-3 border-t border-border pt-4">
      {open ? (
        <p className="text-sm text-muted">
          Your appeal is with our team. We'll reply here.
        </p>
      ) : editing ? (
        <AppealForm
          label={label}
          busy={busy}
          onCancel={() => setEditing(false)}
          onSubmit={(msg) => {
            onSubmit(msg);
            setEditing(false);
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
            Appeal this decision
          </Button>
        </div>
      )}
      <p className="text-xs text-muted">
        Need more help?{" "}
        <Link
          href={`/support?subject=${encodeURIComponent(label)}`}
          className="text-primary hover:underline"
        >
          Contact support
        </Link>
      </p>
    </div>
  );
}
