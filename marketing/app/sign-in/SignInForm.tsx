"use client";

import { useState, type SubmitEvent } from "react";
import { requestSignInLink } from "./actions";
import { Button, Field } from "@affilhomes/shared/ui";

export function SignInForm({ next }: { next: string }) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const res = await requestSignInLink(fd);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setSent(true);
  }

  if (sent) {
    return (
      <p className="mt-6 text-sm">
        If that email has access, a sign-in link is on its way.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <input type="hidden" name="next" value={next} />
      <Field
        name="email"
        type="email"
        label="Email"
        required
        inputClassName="px-3 py-2"
        error={error ?? undefined}
      />
      {error && <p className="text-sm text-red-700">{error}</p>}
      <Button
        type="submit"
        disabled={busy}
        isLoading={busy}
        loadingText="Sending…"
        fullWidth
      >
        Send sign-in link
      </Button>
    </form>
  );
}
