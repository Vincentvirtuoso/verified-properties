"use client";

import { FormEvent, useState } from "react";
import { Button } from "@affilhomes/shared/ui/Button";
import {
  resendSignupEmailOtp,
  verifySignupEmailOtp,
} from "@affilhomes/shared/supabase/auth";

export function EmailOtpForm({
  email,
  onVerified,
  initiallySent = true,
}: {
  email: string;
  onVerified: () => Promise<void> | void;
  initiallySent?: boolean;
}) {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(initiallySent);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const resend = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await resendSignupEmailOtp(email);
      setSent(true);
      setToken("");
      setMessage("A new verification code has been sent.");
    } catch {
      setError("We couldn't send a new code. Wait a moment and try again.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || !/^\d{6}$/.test(token.trim())) return;

    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await verifySignupEmailOtp(email, token.trim());
      setMessage("Your email is verified. Continuing…");
      await onVerified();
    } catch {
      setError(
        "That code is invalid, expired, or already used. Request a new code and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {sent && (
        <form onSubmit={submit} className="space-y-3">
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium text-foreground">6-digit code</span>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={token}
              onChange={(event) => setToken(event.target.value.replace(/\D/g, "").slice(0, 6))}
              disabled={busy}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              aria-describedby="email-otp-status"
            />
          </label>
          <Button type="submit" size="sm" disabled={token.length !== 6 || busy} isLoading={busy}>
            Verify email
          </Button>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {!sent && (
          <Button type="button" size="sm" disabled={busy} isLoading={busy} onClick={resend}>
            Send verification code
          </Button>
        )}
        {sent && (
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={resend}>
            Resend code
          </Button>
        )}
      </div>
      {error && <p id="email-otp-status" role="alert" className="text-sm text-destructive">{error}</p>}
      {message && <p id="email-otp-status" role="status" className="text-sm text-muted">{message}</p>}
    </div>
  );
}
