"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LuCheck, LuLoader, LuTriangleAlert } from "react-icons/lu";
import { Button } from "@affilhomes/shared/ui/Button";
import { JvApiError, verifyJvPurchase } from "@/lib/jv-api";

type ReturnState = "verifying" | "active" | "failed";

const MAX_ATTEMPTS = 10;
const RETRY_MS = 2000;

export default function JvSubscribeReturnPage() {
  return (
    <Suspense fallback={null}>
      <ReturnContent />
    </Suspense>
  );
}

function ReturnContent() {
  const params = useSearchParams();
  const reference = params.get("reference") ?? params.get("trxref");

  const [state, setState] = useState<ReturnState>("verifying");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!reference) {
      setState("failed");
      setMessage("We couldn't find a payment reference in this link.");
      return;
    }

    let cancelled = false;

    (async () => {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        try {
          const status = await verifyJvPurchase(reference);
          if (cancelled) return;

          if (status === "activated" || status === "already_paid") {
            setState("active");
            return;
          }
          if (status !== "pending") {
            setState("failed");
            setMessage(
              status === "amount_mismatch"
                ? "The amount paid didn't match the plan price. Contact support with your reference."
                : "We couldn't match this payment to a subscription. Contact support with your reference.",
            );
            return;
          }
        } catch (err) {
          if (cancelled) return;
          if (err instanceof JvApiError && err.status === 401) {
            setState("failed");
            setMessage("Sign in again to finish confirming your payment.");
            return;
          }
          // Other errors are often transient. Keep polling.
        }

        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }

      if (!cancelled) {
        setState("failed");
        setMessage(
          "Your payment is still being confirmed. Check My JV Threads in a few minutes, or contact support with your reference.",
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reference]);

  return (
    <main className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-card border border-border rounded-2xl p-8 text-center">
        {state === "verifying" && (
          <>
            <LuLoader className="w-10 h-10 mx-auto mb-4 text-primary animate-spin" />
            <h1 className="text-xl font-semibold text-foreground mb-2">
              Confirming your payment
            </h1>
            <p className="text-sm text-muted">
              This usually takes a few seconds. Don't close this page.
            </p>
          </>
        )}

        {state === "active" && (
          <>
            <LuCheck className="w-12 h-12 mx-auto mb-4 text-primary" />
            <h1 className="text-xl font-semibold text-foreground mb-2">
              You're subscribed
            </h1>
            <p className="text-sm text-muted mb-6">
              You can now browse and respond to JV requests.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Button asChild>
                <Link href="/jv-opportunity">Browse JV requests</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/jv-opportunity/threads">My JV Threads</Link>
              </Button>
            </div>
          </>
        )}

        {state === "failed" && (
          <>
            <LuTriangleAlert className="w-10 h-10 mx-auto mb-4 text-red-600" />
            <h1 className="text-xl font-semibold text-foreground mb-2">
              We couldn't confirm this payment
            </h1>
            <p className="text-sm text-muted mb-2">{message}</p>
            {reference && (
              <p className="text-xs text-muted mb-6">Reference: {reference}</p>
            )}
            <Button asChild variant="outline">
              <Link href="/jv-opportunity/subscribe">Back to plans</Link>
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
