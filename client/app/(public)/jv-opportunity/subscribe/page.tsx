"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LuCheck, LuLock } from "react-icons/lu";
import { Button } from "@affilhomes/shared/ui/Button";
import { useAuth } from "@/contexts/AuthContext";
import { JV_PLANS, isJvPlanId, type JvPlanId } from "@/data/jv-plans";
import {
  JvApiError,
  formatJvDate,
  formatNaira,
  getJvSubscription,
  startJvCheckout,
  toJvViewer,
  type JvOwner,
} from "@/lib/jv-api";

export default function SubscribePage() {
  return (
    <Suspense fallback={null}>
      <SubscribeContent />
    </Suspense>
  );
}

// Companies buy for the company. Everyone else buys for themselves.
function resolveOwner(user: {
  _id: string;
  activeRole?: unknown;
  companyId?: unknown;
}): JvOwner | null {
  const role = String(user.activeRole ?? "").toLowerCase();
  if (role !== "company") return { ownerType: "agent", ownerId: user._id };

  const company = user.companyId;
  const companyId =
    typeof company === "string"
      ? company
      : (company as { _id?: string } | undefined)?._id;
  return companyId ? { ownerType: "company", ownerId: companyId } : null;
}

function SubscribeContent() {
  const params = useSearchParams();
  const { user, isAuthenticated, isLoading } = useAuth();
  const viewer = useMemo(() => (user ? toJvViewer(user) : null), [user]);

  const requestedPlan = params.get("plan");
  const [planId, setPlanId] = useState<JvPlanId>(
    isJvPlanId(requestedPlan) ? requestedPlan : "monthly",
  );
  const [current, setCurrent] = useState<{
    status: "active";
    expiresAt: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!viewer || viewer.role === "viewer") return;
    getJvSubscription(viewer)
      .then(setCurrent)
      .catch(() => setCurrent(null));
  }, [viewer]);

  if (isLoading) return null;

  if (!isAuthenticated || !user || !viewer) {
    return (
      <main className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
        <LuLock className="w-10 h-10 mb-4 text-primary" />
        <p className="text-subtle mb-6">Sign in to subscribe.</p>
        <Button asChild>
          <Link href="/login">Sign in</Link>
        </Button>
      </main>
    );
  }

  if (viewer.role === "viewer") {
    return (
      <main className="min-h-[60vh] flex flex-col items-center justify-center px-4 text-center">
        <h1 className="text-2xl font-bold text-foreground mb-2">
          Subscriptions are for agents and companies
        </h1>
        <p className="text-subtle mb-6">
          You can still post a partnership request and follow its responses.
        </p>
        <Button asChild variant="outline">
          <Link href="/jv-opportunity/new">Post a request</Link>
        </Button>
      </main>
    );
  }

  const plan = JV_PLANS.find((p) => p.id === planId)!;

  const handleCheckout = async () => {
    const owner = resolveOwner(user);
    if (!owner) {
      setError(
        "We couldn't find your company. Refresh the page and try again.",
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const url = await startJvCheckout(owner, planId);
      // Stay busy while the browser leaves for Paystack.
      window.location.assign(url);
    } catch (err) {
      setError(
        err instanceof JvApiError
          ? err.message
          : "Could not start checkout. Try again.",
      );
      setBusy(false);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-4 py-12">
      <header className="text-center mb-10">
        <h1 className="text-3xl md:text-4xl font-bold text-foreground">
          JV Request Access
        </h1>
        <p className="text-subtle mt-3 max-w-2xl mx-auto">
          Subscribe to browse open partnership requests and respond to posters.
          Posters' details stay hidden until they accept your response.
        </p>
        {current && (
          <p className="mt-4 text-sm text-primary">
            Your access is active until {formatJvDate(current.expiresAt)}.
            Buying again extends it.
          </p>
        )}
      </header>

      <div className="grid gap-6 md:grid-cols-3">
        {JV_PLANS.map((p) => {
          const isSelected = p.id === planId;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPlanId(p.id)}
              aria-pressed={isSelected}
              className={`relative text-left flex flex-col p-6 bg-card rounded-2xl border-2 transition-all duration-300 ${
                isSelected
                  ? "border-primary shadow-xl"
                  : "border-border hover:border-primary/50"
              }`}
            >
              {p.popular && (
                <span className="absolute top-0 right-6 -translate-y-1/2 bg-primary text-xs font-bold px-3 py-1 rounded-full text-white">
                  Most popular
                </span>
              )}
              <h2 className="text-xl font-bold text-foreground">{p.name}</h2>
              <p className="mt-3">
                <span className="text-3xl font-extrabold text-foreground">
                  {formatNaira(p.priceNaira)}
                </span>
                <span className="text-subtle ml-1">
                  /{" "}
                  {p.durationDays === 7
                    ? "week"
                    : p.durationDays === 30
                      ? "month"
                      : "year"}
                </span>
              </p>
              <ul className="mt-5 space-y-2.5 grow">
                {p.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2.5 text-sm text-subtle"
                  >
                    <LuCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 bg-card border border-border rounded-xl p-6">
        <div>
          <p className="text-sm text-muted">Selected plan</p>
          <p className="text-lg font-semibold text-foreground">
            {plan.name} · {formatNaira(plan.priceNaira)}
          </p>
          <p className="text-xs text-muted mt-1">
            You'll pay securely on Paystack. This is a one-time payment, not a
            recurring charge.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button onClick={handleCheckout} disabled={busy}>
            {busy ? "Redirecting to Paystack…" : `Pay for ${plan.name}`}
          </Button>
        </div>
      </div>
    </main>
  );
}
