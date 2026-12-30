"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { PageSpinner } from "@affilhomes/shared/ui/Spinner";
import { supabase } from "@affilhomes/shared/supabase/client";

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
      <main className="mx-auto max-w-xl px-6 py-24">
        <h1 className="text-2xl font-semibold">Account access unavailable</h1>
        <p className="mt-3 text-slate-600">
          This account cannot currently authorize a LEXTRACK session. Please
          contact support.
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-16">
      <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <div className="mb-8">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-800">
            SECURE ACCOUNT CONNECTION
          </span>

          <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">
            Continue to LEXTRACK?
          </h1>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            You are authorizing LEXTRACK to identify your existing Vetting
            Properties account and connect you to the corresponding LEXTRACK
            account.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Signed-in account
          </p>

          <p className="mt-3 font-semibold text-slate-900">
            {user?.name ?? "Vetting Properties user"}
          </p>

          <p className="mt-1 text-sm text-slate-600">{user?.email}</p>

          <p className="mt-3 text-xs text-slate-500">
            Account type: {user?.activeRole ?? "User"}
          </p>
        </div>

        <div className="mt-6 space-y-3 text-sm leading-6 text-slate-600">
          <p>
            By continuing, you consent to sharing your verified email address,
            account identifier and account type with LEXTRACK for identity
            matching.
          </p>

          <p>
            Your LEXTRACK account retains its existing permissions and account
            role. This connection does not create a new LEXTRACK account.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={approve}
          disabled={busy || !nonce}
          className="mt-8 flex min-h-12 w-full items-center justify-center rounded-xl bg-[#142A32] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#203D43] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Connecting securely..." : "Approve and continue"}
        </button>

        <a
          href={lextrackSignIn}
          className="mt-4 flex justify-center text-sm font-medium text-slate-500 hover:text-slate-900"
        >
          Cancel and return to LEXTRACK
        </a>
      </section>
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
