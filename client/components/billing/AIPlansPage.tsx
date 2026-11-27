"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LuCheck, LuLock, LuPhone, LuSparkles } from "react-icons/lu";
import { Breadcrumbs } from "@/components/common/BreadCrumbs";

import { createClient } from "@affilhomes/shared/supabase/client";
import { Button, VerifiedBadge } from "@affilhomes/shared/ui";
import { Alert } from "@affilhomes/shared/ui/Alert";
import { Skeleton } from "@affilhomes/shared/ui/Skeleton";
import { cn } from "@/lib/utils";
import { isLive } from "@/lib/ai-plans";
import {
  AI_DISCLOSURE,
  AI_TIERS,
  TIER_ORDER,
  tierRank,
  type Tier,
} from "@/lib/ai-tiers";

// ---------- Types ----------

type SubRow = {
  tier: Tier;
  status: "free" | "trialing" | "active" | "past_due" | "canceled";
  trial_used: boolean;
  trial_ends_at: string | null;
  current_period_end: string | null;
  grace_until: string | null;
};

export type ListingPreview = {
  id: string;
  title: string;
  propertyType?: string | null;
  priceNaira: number | null;
  bedrooms: number | null;
  bathrooms?: number | null;
  area?: number | null;
  areaUnit?: string | null;
  location: string | null;
  available: boolean;
};

export type AgentPreview = {
  name: string;
  role: string;
  companyName: string;
};

interface AIPlansPageProps {
  ownerType: "company" | "agent";
  ownerId: string;
  canManage: boolean;
  verified: boolean;
  breadcrumbs: { href?: string; label: string }[];
  listings?: ListingPreview[];
  agent?: AgentPreview;
}



type SimQA = {
  question: string;
  answer: string;
  category: "pricing" | "property" | "location" | "availability";
};

function isLandListing(listing: ListingPreview) {
  return listing.propertyType?.trim().toLowerCase() === "land";
}

function buildSimulation(
  listing: ListingPreview,
  _agent: AgentPreview,
  tier: Tier,
): SimQA[] {
  const land = isLandListing(listing);

  const qa: SimQA[] = [
    {
      category: "pricing",
      question: "How much is this property?",
      answer:
        listing.priceNaira !== null && listing.priceNaira !== undefined
          ? `The asking price is ${money(listing.priceNaira)}.`
          : "The asking price isn't available in the listing, so I can't confirm it.",
    },
    {
      category: "property",
      question: "What type of property is this?",
      answer: listing.propertyType
        ? `This is a ${listing.propertyType.replace(/_/g, " ")} property.`
        : "The property type isn't specified in the listing.",
    },
  ];

  // Land does not have bedrooms.
  if (land) {
    qa.push({
      category: "property",
      question: "What is the size of the land?",
      answer:
        listing.area != null
          ? `The listed land area is ${listing.area.toLocaleString("en-NG")} ${listing.areaUnit ?? "square metres"}.`
          : "The land size isn't specified in the listing, so I can't give you an accurate measurement.",
    });
  } else {
    qa.push({
      category: "property",
      question: "How many bedrooms does it have?",
      answer:
        listing.bedrooms != null
          ? `It has ${listing.bedrooms} bedroom${listing.bedrooms === 1 ? "" : "s"}.`
          : "The bedroom count isn't provided in this listing.",
    });

    if (listing.bathrooms != null) {
      qa.push({
        category: "property",
        question: "How many bathrooms does it have?",
        answer: `It has ${listing.bathrooms} bathroom${listing.bathrooms === 1 ? "" : "s"}.`,
      });
    }
  }

  qa.push(
    {
      category: "location",
      question: "Where is the property located?",
      answer: listing.location
        ? `The property is located in ${listing.location}.`
        : "The location details aren't available in this listing.",
    },
    {
      category: "availability",
      question: "Is the property still available?",
      answer: listing.available
        ? `The listing is currently marked as active. I'd recommend confirming availability before proceeding.`
        : `This listing isn't currently marked as available.`,
    },
  );

  return qa;
}

function money(n: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(n);
}

// ---------- Helpers ----------

// Shown until the agent's name, role and company are set.
const PLACEHOLDER_AGENT: AgentPreview = {
  name: "[Agent name]",
  role: "[Role]",
  companyName: "[Company name]",
};

const fmt = (value: string) =>
  new Date(value).toLocaleDateString("en-NG", { dateStyle: "medium" });

async function functionError(error: unknown) {
  const response = (error as { context?: Response }).context;
  if (response) {
    try {
      const body = await response.json();
      if (body?.error) return body.error as string;
    } catch {
      // Not JSON, fall through.
    }
  }
  return "Something went wrong. Please try again.";
}

// ---------- Component ----------

export function AIPlansPage({
  ownerType,
  ownerId,
  canManage,
  verified,
  breadcrumbs,
  listings = [],
  agent = PLACEHOLDER_AGENT,
}: AIPlansPageProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [sub, setSub] = useState<SubRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(
    listings[0]?.id ?? null,
  );
  const [activeSimulationIndex, setActiveSimulationIndex] = useState(0);

  useEffect(() => {
    setActiveSimulationIndex(0);
  }, [selectedListingId]);

  const verifying = searchParams.get("verify") === "1";
  const live = isLive(sub);
  const currentTier = (sub?.tier as Tier | undefined) ?? null;
  const trialAvailable = canManage && verified && !live && !sub?.trial_used;
  const canBuy =
    canManage &&
    verified &&
    (!live || sub?.status === "trialing" || sub?.status === "canceled");

  // Preview tier: the buyer's current tier, or Growth as the reference if none.
  const previewTier: Tier = currentTier ?? "growth";

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === selectedListingId) ?? null,
    [listings, selectedListingId],
  );

  const simulation = useMemo(
    () =>
      selectedListing
        ? buildSimulation(selectedListing, agent, previewTier)
        : [],
    [selectedListing, agent, previewTier],
  );

  const load = useCallback(async () => {
    const { data } = await createClient()
      .from("ai_subscriptions")
      .select(
        "tier, status, trial_used, trial_ends_at, current_period_end, grace_until",
      )
      .eq("owner_type", ownerType)
      .eq("owner_id", ownerId)
      .maybeSingle();
    const next = (data as SubRow) ?? null;
    setSub(next);
    return next;
  }, [ownerType, ownerId]);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  // Payment confirmation polling after returning from Paystack.
  useEffect(() => {
    if (!verifying) return;
    setConfirming(true);
    setTimedOut(false);
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      const next = await load();
      if (isLive(next)) {
        clearInterval(timer);
        setConfirming(false);
        router.replace(pathname);
      } else if (tries >= 10) {
        clearInterval(timer);
        setConfirming(false);
        setTimedOut(true);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [verifying, load, router, pathname]);

  const start = async (tier: Tier, trial: boolean) => {
    const key = `${trial ? "trial" : "buy"}:${tier}`;
    setBusy(key);
    setError(null);
    try {
      const { data, error } = await createClient().functions.invoke(
        "ai-subscribe",
        {
          body: {
            ownerType,
            companyId: ownerType === "company" ? ownerId : undefined,
            tier,
            trial,
          },
        },
      );
      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
        return;
      }
      setError("Couldn't start payment. Please try again.");
    } catch (e) {
      setError(await functionError(e));
    } finally {
      setBusy(null);
    }
  };

  // Upgrades are immediate with prorated billing (decided).
  // Requires the ai-change-plan edge function, which is not built yet.
  const upgrade = async (tier: Tier) => {
    const key = `upgrade:${tier}`;
    setBusy(key);
    setError(null);
    try {
      const { data, error } = await createClient().functions.invoke(
        "ai-change-plan",
        {
          body: {
            ownerType,
            companyId: ownerType === "company" ? ownerId : undefined,
            tier,
          },
        },
      );
      if (error) throw error;
      if (data?.url) {
        window.location.href = data.url;
        return;
      }
      await load();
    } catch (e) {
      setError(await functionError(e));
    } finally {
      setBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6" aria-busy="true">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-14">
      <Breadcrumbs items={breadcrumbs} />

      {/* 1. Outcome headline */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-primary">
            AI calling
          </span>
          {verified && <VerifiedBadge size="md" />}
        </div>
        <h1 className="max-w-3xl text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Every enquiry on your listings gets a response, while you're busy.
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-muted">
          Your AI assistant answers seekers about your properties, using the
          details you publish, and passes serious buyers to you with a summary.
          Set it up once, check how it responds, then go live.
        </p>
      </header>

      {confirming && (
        <Alert>
          Confirming your payment. This usually takes a few seconds.
        </Alert>
      )}
      {timedOut && (
        <Alert variant="warning">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              Payment confirmation is taking longer than expected
            </p>
            <p className="text-sm leading-relaxed text-muted">
              Your payment may still be processing. Check your subscription
              status or contact support if the issue persists.
            </p>
          </div>
        </Alert>
      )}

      {/* Subscription status, shown only once a plan is live */}
      {live && currentTier && (
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Your plan
            </p>
            <p className="text-lg font-semibold text-foreground">
              {AI_TIERS[currentTier].name}
              {sub?.status === "trialing" && " (free trial)"}
            </p>
            <p className="text-sm text-muted">
              {sub?.status === "trialing"
                ? `Trial ends ${fmt(sub.trial_ends_at!)}. Chat only until you subscribe.`
                : sub?.status === "active"
                  ? `Renews ${fmt(sub.current_period_end!)}.`
                  : sub?.status === "canceled"
                    ? `Ends ${fmt(sub.current_period_end!)}.`
                    : `Your plan stays on until ${fmt(sub!.grace_until!)}, then it stops.`}
            </p>
          </div>
          {canManage && sub?.status !== "canceled" && (
            <p className="text-xs text-muted">
              Manage billing on the subscription page.
            </p>
          )}
        </section>
      )}

      {/* 2. Setup flow with simulation */}
      <section className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-foreground">
            Set up your agent in five steps
          </h2>
          <p className="text-sm text-muted">
            Here is how your agent comes together, using your own listings.
          </p>
        </div>

        <ol className="space-y-4">
          {/* Step 1: listings */}
          <FlowStep
            n={1}
            title="Connect your listings"
            body={`${listings.length} live listing${listings.length === 1 ? "" : "s"} can be shown to your agent.`}
          >
            <ul className="flex flex-wrap gap-2">
              {listings.slice(0, 4).map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedListingId(l.id)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs transition-colors",
                      selectedListingId === l.id
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted hover:border-primary/40",
                    )}
                  >
                    {l.title}
                  </button>
                </li>
              ))}
            </ul>
          </FlowStep>

          {/* Step 2: agent setup */}
          <FlowStep
            n={2}
            title="Set your agent's name and role"
            body="Your agent introduces itself on every call, with the disclosure included."
          >
            <div className="rounded-xl bg-muted/5 p-4 text-sm leading-relaxed text-foreground">
              <p>
                Hello, I'm {agent.name}, the {agent.role}, calling on behalf of{" "}
                {agent.companyName}. {AI_DISCLOSURE}
              </p>
            </div>
            {!AI_TIERS[previewTier].customIntroTemplates && (
              <LockedNote text="Custom intro wording is available on Growth and Business." />
            )}
          </FlowStep>

          {/* Step 3: teach */}
          <FlowStep
            n={3}
            title="Teach it your properties"
            body="FAQs are included on every plan. Documents, like brochures and floor plans, are on Growth and Business."
          >
            {!AI_TIERS[previewTier].documentTraining && (
              <LockedNote text="Upload documents so the agent can answer detailed questions. Available on Growth and Business." />
            )}
          </FlowStep>

          {/* Step 4: simulation */}
          <FlowStep
            n={4}
            title="See how it responds"
            body="A preview built from your listing details. This is a simulation, not a live call. Live answers come from your subscribed agent."
          >
            {!selectedListing && (
              <p className="text-sm text-muted">
                Add a live listing to see how your agent would answer seekers
                about it.
              </p>
            )}

            {selectedListing && (
              <div className="overflow-hidden rounded-2xl border border-border bg-card">
                {/* Preview header */}
                <div className="flex items-center justify-between border-b border-border p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <LuSparkles className="h-5 w-5" />
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        Agent preview
                      </p>
                      <p className="text-xs text-muted">
                        Simulated buyer conversation
                      </p>
                    </div>
                  </div>

                  <span className="rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success">
                    Preview mode
                  </span>
                </div>

                <div className="grid md:grid-cols-[220px_1fr]">
                  {/* Buyer questions */}
                  <div className="space-y-2 border-b border-border p-3 md:border-b-0 md:border-r">
                    <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Buyer questions
                    </p>

                    {simulation.map((qa, index) => (
                      <button
                        key={qa.question}
                        type="button"
                        onClick={() => setActiveSimulationIndex(index)}
                        className={cn(
                          "w-full rounded-xl px-3 py-3 text-left text-xs leading-relaxed transition-colors",
                          activeSimulationIndex === index
                            ? "bg-primary/10 font-medium text-primary"
                            : "text-muted hover:bg-muted/10 hover:text-foreground",
                        )}
                      >
                        {qa.question}
                      </button>
                    ))}
                  </div>

                  {/* Conversation */}
                  <div className="flex min-h-75 flex-col justify-between bg-muted/2.5 p-4 sm:p-6">
                    <div className="space-y-5">
                      <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-sm text-primary-foreground">
                          {simulation[activeSimulationIndex]?.question}
                        </div>
                      </div>

                      <div className="flex items-start gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <LuSparkles className="h-4 w-4" />
                        </div>

                        <div className="max-w-[90%] space-y-2">
                          <p className="text-xs font-medium text-muted">
                            {agent.name}
                          </p>

                          <div className="rounded-2xl rounded-tl-sm border border-border bg-card px-4 py-3">
                            <p className="text-sm leading-7 text-foreground">
                              {simulation[activeSimulationIndex]?.answer}
                            </p>
                          </div>

                          {AI_TIERS[previewTier].salesStyle && (
                            <p className="text-xs text-primary">
                              Suggested next step: Offer to arrange a viewing.
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-8 flex items-center justify-between border-t border-border pt-4">
                      <p className="text-xs text-muted">
                        {activeSimulationIndex + 1} of {simulation.length}{" "}
                        questions
                      </p>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={activeSimulationIndex === 0}
                          onClick={() => setActiveSimulationIndex((i) => i - 1)}
                          className="rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40"
                        >
                          Previous
                        </button>

                        <button
                          type="button"
                          disabled={
                            activeSimulationIndex === simulation.length - 1
                          }
                          onClick={() => setActiveSimulationIndex((i) => i + 1)}
                          className="rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground disabled:opacity-40"
                        >
                          Next question
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
            {!AI_TIERS[previewTier].salesStyle && (
              <LockedNote text="Growth and Business agents follow up with a sales-style close, like offering a viewing. Starter keeps a neutral answer-and-stop style." />
            )}
          </FlowStep>

          {/* Step 5: go live */}
          <FlowStep
            n={5}
            title="Go live with Send Enquiry"
            body="When a seeker sends an enquiry on a listing, the agent is triggered. Each conversation ends with a summary you can review."
          >
            <div className="flex items-start gap-3 rounded-xl bg-muted/5 p-4 text-sm text-muted">
              <LuPhone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <p>
                Dialling buyers' phones is coming with telephony. Until then,
                enquiries are answered by the agent in the browser.
              </p>
            </div>
          </FlowStep>
        </ol>
      </section>

      {/* 3. Tier comparison */}
      <section className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-foreground">
            Choose a plan
          </h2>
          <p className="text-sm text-muted">
            All plans are billed monthly. Prices are in naira.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {TIER_ORDER.map((t) => {
            const cfg = AI_TIERS[t];
            const isCurrent = live && currentTier === t;
            const isUpgrade =
              live &&
              currentTier !== null &&
              tierRank(t) > tierRank(currentTier) &&
              sub?.status === "active";
            const isBuyBusy = busy === `buy:${t}`;
            const isTrialBusy = busy === `trial:${t}`;
            const isUpgradeBusy = busy === `upgrade:${t}`;

            return (
              <article
                key={t}
                className={cn(
                  "relative flex flex-col rounded-2xl border bg-card p-6",
                  cfg.recommended && !isCurrent
                    ? "border-primary/60 ring-1 ring-primary/20"
                    : "border-border",
                  isCurrent && "ring-1 ring-primary/30",
                )}
              >
                {cfg.recommended && (
                  <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground">
                    Recommended
                  </span>
                )}
                {isCurrent && (
                  <span className="absolute -top-3 right-6 rounded-full bg-success/10 px-3 py-1 text-[11px] font-semibold text-success">
                    Your plan
                  </span>
                )}

                <h3 className="text-base font-semibold text-foreground">
                  {cfg.name}
                </h3>
                <div className="mt-3 flex flex-wrap items-baseline gap-1">
                  <span className="text-3xl font-semibold tracking-tight text-foreground">
                    {money(cfg.priceNaira)}
                  </span>
                  <span className="text-sm text-muted">/ month</span>
                </div>

                <ul className="my-6 flex-1 space-y-3 border-t border-border pt-5">
                  <Feature>
                    {cfg.numbers} phone number{cfg.numbers > 1 ? "s" : ""}
                    <span className="text-muted"> (with telephony)</span>
                  </Feature>
                  <Feature>
                    {cfg.minutesPerMonth.toLocaleString("en-NG")} call minutes a
                    month
                  </Feature>
                  <Feature>
                    {cfg.simultaneousCalls} calls at the same time
                  </Feature>
                  <Feature>
                    {cfg.documentTraining
                      ? "FAQ and document training"
                      : "FAQ training"}
                  </Feature>
                  <Feature>
                    {cfg.customIntroTemplates
                      ? "Custom intro wording"
                      : "Standard intro wording"}
                  </Feature>
                  <Feature>
                    {cfg.salesStyle
                      ? "Sales-style conversation"
                      : "Neutral answer-and-stop style"}
                  </Feature>
                  <Feature>AI chat included</Feature>
                </ul>

                <div className="space-y-3">
                  {isCurrent ? (
                    <div className="rounded-lg bg-primary/5 px-3 py-3 text-center text-xs font-medium text-primary">
                      You're on this plan
                    </div>
                  ) : isUpgrade ? (
                    canManage && (
                      <Button
                        fullWidth
                        size="sm"
                        disabled={!!busy}
                        isLoading={isUpgradeBusy}
                        onClick={() => upgrade(t)}
                      >
                        Upgrade to {cfg.name}
                      </Button>
                    )
                  ) : (
                    <>
                      {trialAvailable && (
                        <Button
                          variant="outline"
                          size="sm"
                          fullWidth
                          disabled={!!busy || confirming}
                          isLoading={isTrialBusy}
                          onClick={() => start(t, true)}
                        >
                          Start 7-day trial
                        </Button>
                      )}
                      {canBuy && (
                        <Button
                          size="sm"
                          fullWidth
                          disabled={!!busy || confirming}
                          isLoading={isBuyBusy}
                          onClick={() => start(t, false)}
                        >
                          {live ? "Subscribe now" : `Subscribe to ${cfg.name}`}
                        </Button>
                      )}
                      {!live && !canManage && (
                        <p className="text-center text-xs text-muted">
                          Billing access is required to subscribe.
                        </p>
                      )}
                      {!live && canManage && !verified && (
                        <p className="text-center text-xs text-muted">
                          Complete verification to subscribe.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        {error && (
          <div role="alert" className="text-sm text-destructive">
            {error}
          </div>
        )}
      </section>

      {/* 4. Trial and terms */}
      {trialAvailable && (
        <section className="flex items-start gap-4 rounded-2xl border border-border bg-muted/5 p-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <LuSparkles className="h-4 w-4" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              Try it for 7 days first
            </h3>
            <p className="text-sm leading-relaxed text-muted">
              The trial includes AI chat with up to 50 replies. Phone numbers
              and calls are not part of the trial. Subscribe when you're ready,
              and billing starts automatically when the trial ends.
            </p>
            <p className="text-xs text-muted">
              A ₦50 card verification is made and refunded when the trial
              starts.
            </p>
          </div>
        </section>
      )}

      {/* 5. Trust footer */}
      <footer className="flex flex-col gap-2 border-t border-border pt-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Payments are securely processed by Paystack.</p>
        <p>Cancel anytime. Access continues until the end of the period.</p>
      </footer>
    </div>
  );
}

// ---------- Small presentational pieces ----------

function FlowStep({
  n,
  title,
  body,
  children,
}: {
  n: number;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <li className="flex gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
        {n}
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-foreground">{title}</h3>
          <p className="text-sm leading-relaxed text-muted">{body}</p>
        </div>
        {children}
      </div>
    </li>
  );
}

function LockedNote({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-dashed border-primary/30 bg-primary/5 p-4 text-sm text-foreground">
      <LuLock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <p className="leading-relaxed">{text}</p>
    </div>
  );
}

function Feature({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 text-sm text-foreground">
      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
        <LuCheck className="h-3 w-3" />
      </span>
      <span className="leading-relaxed">{children}</span>
    </li>
  );
}
