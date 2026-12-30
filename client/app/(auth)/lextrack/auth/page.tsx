"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { PageSpinner } from "@affilhomes/shared/ui/Spinner";
import { supabase } from "@affilhomes/shared/supabase/client";
import { Alert } from "@affilhomes/shared/ui/Alert";
import { Button } from "@affilhomes/shared/ui";
import { Centered } from "@affilhomes/shared/ui/Centered";

function getInitials(name?: string | null, email?: string | null) {
  const source = name?.trim() || email?.split("@")[0] || "?";
  const parts = source.split(/\s+/).filter(Boolean);
  const initials =
    parts.length > 1 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return initials.toUpperCase();
}

function CheckIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="mt-0.5 h-4 w-4 shrink-0 text-primary"
    >
      <path
        fillRule="evenodd"
        d="M16.7 5.3a1 1 0 010 1.4l-7 7a1 1 0 01-1.4 0l-3-3a1 1 0 111.4-1.4L9 11.6l6.3-6.3a1 1 0 011.4 0z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      <path d="M10 13a5 5 0 007.5.5l3-3a5 5 0 00-7-7l-1.7 1.7" />
      <path d="M14 11a5 5 0 00-7.5-.5l-3 3a5 5 0 007 7l1.7-1.7" />
    </svg>
  );
}

function LextrackAuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const { user, isAuthenticated, isLoading, isSuspended } = useAuth();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const nonce = searchParams.get("nonce") ?? "";
  const requestedNext = searchParams.get("next") ?? "/app";

  // Keep the return destination inside LEXTRACK's app.
  const safeNext =
    requestedNext.startsWith("/app/") &&
    !requestedNext.startsWith("//") &&
    !requestedNext.includes("\\")
      ? requestedNext
      : "/app";

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      const callbackUrl = window.location.pathname + window.location.search;
      router.replace(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
    }
  }, [isLoading, isAuthenticated, router]);

  const approve = async () => {
    if (!nonce || !user?.email || isSuspended) return;

    setBusy(true);
    setError("");

    try {
      const { data, error: invokeError } = await supabase.functions.invoke(
        "issue-lextrack-session",
        {
          body: {
            nonce,
            consent: true,
            nextPath: safeNext,
          },
        },
      );

      if (invokeError) throw invokeError;

      if (
        typeof data?.callbackUrl !== "string" ||
        !data.callbackUrl.startsWith(
          "https://lextrack-ten-kappa.vercel.app/auth/affil/callback",
        )
      ) {
        throw new Error("The LEXTRACK sign-in response was invalid.");
      }

      window.location.assign(data.callbackUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "We could not complete your LEXTRACK sign-in.",
      );
      setBusy(false);
    }
  };

  const lextrackSignIn =
    process.env.NEXT_PUBLIC_LEXTRACK_AUTH_URL ??
    "https://lextrack-ten-kappa.vercel.app/auth/sign-in";

  if (isLoading || !isAuthenticated) {
    return <PageSpinner label="Checking your account..." />;
  }

  if (isSuspended) {
    return (
      <Centered>
        <div className="mx-auto max-w-md text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="h-6 w-6"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4M12 16h.01" strokeLinecap="round" />
            </svg>
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-text">
            Account access unavailable
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted">
            This account cannot currently authorize a LEXTRACK session.{" "}
            <a
              href="/support"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Contact support
            </a>{" "}
            for help.
          </p>
        </div>
      </Centered>
    );
  }

  const displayName = user?.name ?? "Vetting Properties user";
  const initials = getInitials(user?.name, user?.email);

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg px-4 py-12 sm:px-6">
      <div className="w-full max-w-md">
        {/* Connection header */}
        <div className="mb-6 flex items-center justify-center gap-3 text-muted">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-border bg-card text-sm font-semibold text-text shadow-sm">
            <img src="/lextrack-logo.svg" alt="LEXTRACK logo" />
          </div>
          <span className="flex items-center gap-1.5 text-muted/70">
            <span className="h-px w-6 bg-border" />
            <LinkIcon />
            <span className="h-px w-6 bg-border" />
          </span>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-border bg-card text-sm font-semibold text-text shadow-sm">
            <img
              src="/vetting-properties-logo.svg"
              alt="VETTING PROPERTIES logo"
            />
          </div>
        </div>

        <section
          aria-labelledby="lextrack-auth-title"
          className="rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8"
        >
          <header>
            <h1
              id="lextrack-auth-title"
              className="text-2xl font-semibold tracking-tight text-text"
            >
              Continue to LEXTRACK
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted">
              Authorize LEXTRACK to link your existing Vetting Properties
              account to your LEXTRACK account.
            </p>
          </header>

          {/* Signed-in account */}
          <div className="mt-6 flex items-center gap-4 rounded-2xl border border-border bg-muted/10 p-4">
            <div
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-text">{displayName}</p>
              <p className="truncate text-sm text-muted">{user?.email}</p>
            </div>
            <span className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted">
              {user?.activeRole ?? "User"}
            </span>
          </div>

          {/* What is shared */}
          <div className="mt-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              What will be shared
            </p>
            <ul className="mt-3 space-y-2.5 text-sm leading-6 text-text">
              <li className="flex gap-2.5">
                <CheckIcon />
                <span>Your verified email address</span>
              </li>
              <li className="flex gap-2.5">
                <CheckIcon />
                <span>Your account identifier and account type</span>
              </li>
            </ul>
            <p className="mt-4 rounded-xl bg-muted/20 px-4 py-3 text-xs leading-5 text-muted">
              Your LEXTRACK permissions and role stay as they are. This does not
              create a new LEXTRACK account.
            </p>
          </div>

          {error && (
            <div className="mt-6">
              <Alert>{error}</Alert>
            </div>
          )}

          {/* Actions */}
          <div className="mt-8 space-y-3">
            <Button
              type="button"
              onClick={approve}
              fullWidth
              isLoading={busy}
              loadingText="Connecting securely..."
              disabled={busy || !nonce}
            >
              Approve and continue
            </Button>

            <Button
              href={lextrackSignIn}
              variant="ghost"
              fullWidth
              className="font-medium"
            >
              Cancel and return to LEXTRACK
            </Button>
          </div>
        </section>

        <p className="mt-6 text-center text-xs text-muted">
          You can disconnect this link at any time from your account settings.
        </p>
      </div>
    </main>
  );
}

export default function LextrackAuthPage() {
  return (
    <Suspense fallback={<PageSpinner label="Loading secure connection..." />}>
      <LextrackAuthContent />
    </Suspense>
  );
}
