"use client";

import { useState } from "react";
import { Button } from "@affilhomes/shared/ui/Button";
import { Textarea } from "@affilhomes/shared/ui";

export function AppealForm({
  label,
  busy,
  onCancel,
  onSubmit,
}: {
  label: string;
  busy: boolean;
  onCancel: () => void;
  onSubmit: (message: string) => void;
}) {
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);

  const trimmed = text.trim();
  const valid = trimmed.length >= 10;
  const showError = touched && trimmed.length > 0 && !valid;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (valid && !busy) onSubmit(trimmed);
      }}
      className="space-y-2"
    >
      <Textarea
        rows={3}
        maxRows={6}
        maxLength={1000}
        value={text}
        onChange={setText}
        onBlur={() => setTouched(true)}
        label="Why should this be reviewed again?"
        placeholder={`Explain what was incorrect or missing in the ${label.toLowerCase()} decision.`}
        description={
          showError
            ? undefined
            : "Give our team some context — at least 10 characters."
        }
        error={showError ? "Please write at least 10 characters." : undefined}
      />

      <div className="flex items-center justify-end gap-3">
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={!valid || busy}
            isLoading={busy}
          >
            Send appeal
          </Button>
        </div>
      </div>
    </form>
  );
}
