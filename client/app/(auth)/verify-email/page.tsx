"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@affilhomes/shared/ui/Button";
import { PageSpinner } from "@affilhomes/shared/ui/Spinner";
import { useAuth } from "@/contexts/AuthContext";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  try {
    const target = new URL(value, window.location.origin);
    return target.origin === window.location.origin
      ? target.pathname + target.search + target.hash
      : "/";
  } catch {
    return "/";
  }
}

function VerifyEmailContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const email = params.get("email")?.trim() ?? "";
  const next = safeNext(params.get("next"));

  useEffect(() => {
    if (!isLoading && user?.isEmailVerified) router.replace(next);
  }, [isLoading, next, router, user?.isEmailVerified]);

  if (isLoading) return <PageSpinner label="Checking your account" />;

  return (
    <main className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <section className="w-full max-w-md space-y-5 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <header className="space-y-2">
          <h1 className="text-2xl font-bold text-foreground">
            Check your email
          </h1>
          <p className="text-sm text-muted">
            We sent a verification link to{" "}
            <span className="font-medium text-foreground">
              {email || "your email address"}
            </span>
            . Open the link in that email to finish creating your account.
          </p>
        </header>

        <div className="space-y-2 rounded-lg bg-muted/10 p-4 text-sm text-muted">
          <p>Can't find it? Check your spam or promotions folder.</p>
          <p>The link can only be used once and expires after a set time.</p>
        </div>

        <p className="text-sm text-muted">
          Entered the wrong email?{" "}
          <Link className="text-primary hover:underline" href="/register">
            Create an account
          </Link>{" "}
          again with the correct address.
        </p>

        {user && !user.isEmailVerified && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => router.push("/verification")}
          >
            Go to verification settings
          </Button>
        )}
      </section>
    </main>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<PageSpinner label="Loading verification" />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
