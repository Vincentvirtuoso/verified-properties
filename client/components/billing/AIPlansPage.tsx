"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LuLock, LuSparkles } from "react-icons/lu";

import { createClient } from "@affilhomes/shared/supabase/client";
import {
  Button,
  Checkbox,
  RadioGroup,
  VerifiedBadge,
} from "@affilhomes/shared/ui";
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
import { Callout } from "@affilhomes/shared/ui/Callout";
import { useConfirm } from "@/contexts/ConfirmDialog";
import { DEFAULT_ROLE, useAssistantConfig } from "@/hooks/useAssistantConfig";
import { useCompany } from "@/hooks/useCompany";
import { useCompanyAccess } from "@/hooks/useCompany";

function estimateUpgradeNaira(
  currentNaira: number,
  newNaira: number,
  periodEnd: string,
) {
  const msLeft = new Date(periodEnd).getTime() - Date.now();
  const remaining = Math.min(1, Math.max(0, msLeft / (30 * 86_400_000)));
  return Math.round((newNaira - currentNaira) * remaining);
}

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
  canManage: canManageProp,
  verified,
  listings = [],
  // agent = PLACEHOLDER_AGENT,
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
  const [checking, setChecking] = useState(false);
  const [checkMessage, setCheckMessage] = useState<string | null>(null);
  const [selectedListingId, setSelectedListingId] = useState<string | null>(
    listings[0]?.id ?? null,
  );
  const [configErrorDismissed, setConfigErrorDismissed] = useState(false);
  const [activeSimulationIndex, setActiveSimulationIndex] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const { confirm } = useConfirm();
  const {
    config,
    loading: configLoading,
    error: configError,
  } = useAssistantConfig(ownerType, ownerId);
  const { company, can } = useCompanyAccess(
    ownerType === "company" ? ownerId : undefined,
  );

  const canManage =
    ownerType === "company" ? can("manage_billing") : canManageProp;

  useEffect(() => {
    setActiveSimulationIndex(0);
  }, [selectedListingId]);

  const verifying = searchParams.get("verify") === "1";

  const reference = searchParams.get("reference") ?? searchParams.get("trxref");
  const live = isLive(sub);
  const currentTier = (sub?.tier as Tier | undefined) ?? null;
  const trialAvailable = canManage && verified && !live && !sub?.trial_used;
  const canBuy =
    canManage &&
    verified &&
    (!live || sub?.status === "trialing" || sub?.status === "canceled");

  const previewTier: Tier = currentTier ?? "growth";

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === selectedListingId) ?? null,
    [listings, selectedListingId],
  );

  const agent = useMemo<AgentPreview>(
    () =>
      config
        ? {
            name: config.assistant_name,
            role: config.role ?? DEFAULT_ROLE,
            companyName: ownerType === "company" && company ? company.name : "",
          }
        : PLACEHOLDER_AGENT,
    [config, company, ownerType],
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

  // Manual fallback: ask Paystack directly about this payment.
  const checkPayment = async () => {
    if (!reference) {
      setCheckMessage(
        "We couldn't find the payment reference. Contact support with the email you paid with.",
      );
      return;
    }
    setChecking(true);
    setCheckMessage(null);
    try {
      const { data, error } = await createClient().functions.invoke(
        "paystack-verify-subscription",
        { body: { reference } },
      );
      if (error) throw error;

      switch (data?.status) {
        case "trialing":
        case "active": {
          const next = await load();
          if (isLive(next)) {
            setTimedOut(false);
            router.replace(pathname);
          } else {
            setCheckMessage(
              "Payment confirmed. Your plan is still updating, so refresh in a moment.",
            );
          }
          break;
        }
        case "duplicate":
          setCheckMessage(
            "This payment is already being processed. Give it a moment, then refresh.",
          );
          break;
        case "pending":
          setCheckMessage(
            "Paystack still shows this payment as pending. Try again in a minute.",
          );
          break;
        default:
          setCheckMessage(
            "We couldn't start your plan from this payment. Contact support if you were charged.",
          );
      }
    } catch (e) {
      setCheckMessage(await functionError(e));
    } finally {
      setChecking(false);
    }
  };

  const start = async (tier: Tier, trial: boolean) => {
    const key = `${trial ? "trial" : "buy"}:${tier}`;
    setBusy(key);
    setError(null);
    try {
      const { data, error } = await createClient().functions.invoke(
        "paystack-initialize",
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
  // Upgrades charge the saved card immediately, so confirm first.
  const upgrade = async (tier: Tier) => {
    if (!sub || !currentTier) return;

    const cfg = AI_TIERS[tier];
    const current = AI_TIERS[currentTier];
    const estimate = estimateUpgradeNaira(
      current.priceNaira,
      cfg.priceNaira,
      sub.current_period_end!,
    );
    const renewsOn = new Date(sub.current_period_end!).toLocaleDateString(
      "en-NG",
      {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Africa/Lagos",
      },
    );

    const approved = await confirm({
      title: `Upgrade to ${cfg.name}?`,
      message: `Your saved card will be charged about ${money(estimate)} now, covering the rest of your current period. ${cfg.name} then bills ${money(cfg.priceNaira)} a month from ${renewsOn}.`,
      confirmLabel: `Pay about ${money(estimate)} and upgrade`,
      cancelLabel: "Keep current plan",
      variant: "warning",
    });
    if (!approved) return;

    const key = `upgrade:${tier}`;
    setBusy(key);
    setError(null);
    setNotice(null);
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

      const chargedNaira = (data?.chargedKobo ?? 0) / 100;
      setNotice(
        chargedNaira > 0
          ? `Upgraded to ${cfg.name}. ${money(chargedNaira)} was charged to your card.`
          : `Upgraded to ${cfg.name}. No charge was needed.`,
      );
      await load();
    } catch (e) {
      setError(await functionError(e));
    } finally {
      setBusy(null);
    }
  };

  if (loading || configLoading) {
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
    <div className="mx-auto max-w-6xl space-y-10">
      {/* Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-primary">
              AI Assistant
            </span>
            {verified && <VerifiedBadge size="md" />}
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            AI enquiry assistant
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-muted">
            Review your assistant, see how it handles property enquiries, and
            manage your subscription.
          </p>
        </div>

        <a
          href="#plans"
          className="inline-flex w-fit items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          {live ? "View plans" : "Choose a plan"}
        </a>
      </header>

      {confirming && (
        <Callout open variant="info" position="bottom-right">
          Confirming your payment. This usually takes a few seconds.
        </Callout>
      )}

      <Callout
        open={!!configError && !configErrorDismissed}
        onClose={() => setConfigErrorDismissed(true)}
        variant="danger"
        title="Couldn't load your assistant"
        position="bottom-right"
        aria-label="Assistant settings error"
      >
        {configError} Buyers will hear the default assistant name until this is
        fixed.
      </Callout>

      {notice && (
        <div role="status" className="text-sm font-medium text-success">
          {notice}
        </div>
      )}

      {timedOut && (
        <Alert variant="warning">
          <div className="space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                Payment confirmation is taking longer than expected
              </p>
              <p className="text-sm leading-relaxed text-muted">
                Your payment may still be processing. You can check it now, or
                reload this page. Contact support if the issue persists.
              </p>
            </div>

            <button
              type="button"
              onClick={checkPayment}
              disabled={checking}
              className="inline-flex items-center justify-center rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {checking ? "Checking payment..." : "Check payment now"}
            </button>

            {checkMessage && (
              <p className="text-sm leading-relaxed text-muted">
                {checkMessage}
              </p>
            )}
          </div>
        </Alert>
      )}

      {/* Dashboard overview */}
      <section id="overview" className="scroll-mt-24 space-y-4">
        <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
          {/* Subscription overview */}
          <article className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wider text-muted">
                  Subscription
                </p>

                <h2 className="text-xl font-semibold text-foreground">
                  {live && currentTier
                    ? AI_TIERS[currentTier].name
                    : "No active plan"}
                </h2>
              </div>

              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
                  live
                    ? "bg-success/10 text-success"
                    : "bg-muted/10 text-muted",
                )}
              >
                {sub?.status === "trialing"
                  ? "Free trial"
                  : sub?.status === "active"
                    ? "Active"
                    : sub?.status === "past_due"
                      ? "Payment overdue"
                      : sub?.status === "canceled"
                        ? "Canceled"
                        : "Not subscribed"}
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-muted">
              {sub?.status === "trialing"
                ? `Your trial ends ${fmt(sub.trial_ends_at!)}. AI chat is available during the trial.`
                : sub?.status === "active"
                  ? `Your subscription renews ${fmt(sub.current_period_end!)}.`
                  : sub?.status === "canceled"
                    ? `Your access ends ${fmt(sub.current_period_end!)}.`
                    : sub?.status === "past_due"
                      ? `Your plan remains available until ${fmt(sub!.grace_until!)}, then access stops.`
                      : "Choose a subscription to start using your AI enquiry assistant."}
            </p>

            {live && canManage && sub?.status !== "canceled" && (
              <p className="mt-4 text-xs text-muted">
                Billing can be managed from your subscription page.
              </p>
            )}
          </article>

          {/* Listing overview */}
          <article className="rounded-2xl border border-border bg-card p-5 sm:p-6">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              Property listings
            </p>

            <div className="mt-2 flex items-end gap-2">
              <span className="text-3xl font-semibold tracking-tight text-foreground">
                {listings.length}
              </span>
              <span className="pb-1 text-sm text-muted">
                available to preview
              </span>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-muted">
              Your assistant uses listing information to respond to property
              enquiries.
            </p>

            {listings.length > 0 && (
              <p className="mt-4 text-xs text-muted">
                Currently previewing:{" "}
                <span className="font-medium text-foreground">
                  {selectedListing?.title ?? "Select a property below"}
                </span>
              </p>
            )}
          </article>
        </div>
      </section>

      {/* Section navigation */}
      <nav
        aria-label="AI assistant sections"
        className="sticky top-0 z-20 -mx-4 border-y border-border bg-background/95 px-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3"
      >
        <div className="flex gap-6 overflow-x-auto">
          {[
            ["overview", "Overview"],
            ["configuration", "Configuration"],
            ["preview", "Preview"],
            ["plans", "Plans"],
          ].map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="shrink-0 border-b-2 border-transparent py-3.5 text-sm font-medium text-muted transition-colors hover:border-primary hover:text-foreground"
            >
              {label}
            </a>
          ))}
        </div>
      </nav>

      {/* Configuration */}
      <section id="configuration" className="scroll-mt-24 space-y-5">
        <div>
          <h2 className="text-xl font-semibold text-foreground">
            Assistant configuration
          </h2>
          <p className="mt-1 text-sm text-muted">
            Review the information and capabilities that shape your assistant.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Property selection */}
          <article className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Property information
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Select a listing to use in the assistant preview.
                </p>
              </div>

              <span className="rounded-full bg-muted/10 px-2.5 py-1 text-xs text-muted">
                {listings.length} listings
              </span>
            </div>

            {listings.length > 0 ? (
              <RadioGroup
                name="property-informations"
                className="mt-4"
                options={listings.map((listing) => ({
                  value: listing.id,
                  label: listing.title,
                  description: listing.location || "Location not provided",
                }))}
                value={selectedListingId as string}
                onChange={setSelectedListingId}
              />
            ) : (
              <div className="mt-4 rounded-xl bg-muted/5 p-4">
                <p className="text-sm font-medium text-foreground">
                  No listings available
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Add a live property listing to preview how the assistant
                  responds to buyer enquiries.
                </p>
              </div>
            )}
          </article>

          {/* Assistant identity */}
          <article className="rounded-2xl border border-border bg-card p-5">
            <h3 className="text-sm font-semibold text-foreground">
              Assistant identity
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              This is how your assistant introduces itself.
            </p>

            <div className="mt-4 rounded-xl bg-muted/5 p-4">
              <div className="mb-3 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <LuSparkles className="h-4 w-4" />
                </div>

                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {agent.name}
                  </p>
                  <p className="text-xs text-muted">{agent.role}</p>
                </div>
              </div>

              <p className="text-sm leading-relaxed text-foreground">
                Hello, I'm {agent.name}, the {agent.role}, calling on behalf of{" "}
                {agent.companyName}. {AI_DISCLOSURE}
              </p>
            </div>

            {!AI_TIERS[previewTier].customIntroTemplates && (
              <div className="mt-3">
                <LockedNote text="Custom introduction wording is available on Growth and Business." />
              </div>
            )}
          </article>

          {/* Training */}
          <article className="rounded-2xl border border-border bg-card p-5 lg:col-span-2">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-foreground">
                  Property knowledge
                </h3>
                <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted">
                  The assistant uses property information and FAQs to respond to
                  enquiries. Additional document training depends on your plan.
                </p>
              </div>

              <span className="w-fit rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success">
                FAQ training included
              </span>
            </div>

            {!AI_TIERS[previewTier].documentTraining && (
              <div className="mt-4">
                <LockedNote text="Document training for brochures and floor plans is available on Growth and Business." />
              </div>
            )}

            {AI_TIERS[previewTier].documentTraining && (
              <p className="mt-4 text-xs text-muted">
                Your selected plan supports document training.
              </p>
            )}
          </article>
        </div>
      </section>

      {/* Assistant preview */}
      <section id="preview" className="scroll-mt-24 space-y-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              Test your assistant
            </h2>
            <p className="mt-1 text-sm text-muted">
              Explore sample responses using your selected property.
            </p>
          </div>

          <span className="w-fit rounded-full border border-border px-3 py-1 text-xs text-muted">
            Simulation · Not a live conversation
          </span>
        </div>

        {selectedListing ? (
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <LuSparkles className="h-5 w-5" />
                </div>

                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {agent.name}
                  </p>
                  <p className="truncate text-xs text-muted">
                    Previewing {selectedListing.title}
                  </p>
                </div>
              </div>

              <span className="text-xs text-muted">
                Sample buyer conversation
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[250px_minmax(0,1fr)]">
              {/* Questions */}
              <aside className="border-b border-border p-3 md:border-b-0 md:border-r">
                <p className="px-2 py-2 text-xs font-semibold uppercase tracking-wider text-muted">
                  Buyer questions
                </p>

                <div className="flex gap-2 whitespace-nowrap overflow-x-auto md:flex-col md:overflow-y-auto">
                  {simulation.map((qa, index) => (
                    <button
                      key={qa.question}
                      type="button"
                      onClick={() => setActiveSimulationIndex(index)}
                      aria-pressed={activeSimulationIndex === index}
                      className={cn(
                        "min-w-48 rounded-xl px-3 py-3 text-left text-xs leading-relaxed transition-colors md:min-w-0",
                        activeSimulationIndex === index
                          ? "bg-primary/10 font-medium text-primary"
                          : "text-muted hover:bg-muted/10 hover:text-foreground",
                      )}
                    >
                      {qa.question}
                    </button>
                  ))}
                </div>
              </aside>

              {/* Conversation */}
              <div className="flex min-h-80 flex-col justify-between bg-muted/2.5 p-4 sm:p-6">
                <div className="space-y-6">
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-sm text-primary-foreground">
                      {simulation[activeSimulationIndex]?.question}
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <LuSparkles className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 max-w-[90%] space-y-2">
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

                <div className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-4">
                  <p className="text-xs text-muted">
                    Question {activeSimulationIndex + 1} of {simulation.length}
                  </p>

                  <div className="flex gap-2">
                    <Button
                      size="xs"
                      variant="outline"
                      type="button"
                      disabled={activeSimulationIndex === 0}
                      onClick={() => setActiveSimulationIndex((i) => i - 1)}
                    >
                      Previous
                    </Button>
                    <Button
                      size="xs"
                      type="button"
                      disabled={activeSimulationIndex >= simulation.length - 1}
                      onClick={() => setActiveSimulationIndex((i) => i + 1)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card p-8 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <LuSparkles className="h-5 w-5" />
            </div>

            <h3 className="mt-4 text-sm font-semibold text-foreground">
              Select a property to begin
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted">
              Choose one of your available listings in Assistant configuration
              to explore sample buyer questions and responses.
            </p>

            <a
              href="#configuration"
              className="mt-4 inline-flex text-sm font-medium text-primary hover:underline"
            >
              Choose a property
            </a>
          </div>
        )}

        {!AI_TIERS[previewTier].salesStyle && (
          <LockedNote text="Growth and Business plans include sales-style follow-ups, such as offering to arrange a viewing. Starter uses a neutral answer-and-stop style." />
        )}
      </section>

      {/* Plans */}
      <section id="plans" className="scroll-mt-24 space-y-5">
        <div>
          <h2 className="text-xl font-semibold text-foreground">
            Plans and pricing
          </h2>
          <p className="mt-1 text-sm text-muted">
            Compare the available plans and choose what works for your business.
            Prices are billed monthly in naira.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {TIER_ORDER.map((t) => {
            const cfg = AI_TIERS[t];
            const isCurrent = live && currentTier === t;

            const isUpgrade =
              live &&
              currentTier !== null &&
              tierRank(t) > tierRank(currentTier) &&
              sub?.status === "active";

            // Lower tiers on an active paid plan. Downgrades are not offered.
            const isDowngrade =
              live &&
              currentTier !== null &&
              tierRank(t) < tierRank(currentTier) &&
              sub?.status === "active";

            const isBuyBusy = busy === `buy:${t}`;
            const isTrialBusy = busy === `trial:${t}`;
            const isUpgradeBusy = busy === `upgrade:${t}`;

            return (
              <article
                key={t}
                className={cn(
                  "relative flex flex-col rounded-2xl border bg-card p-5 sm:p-6",
                  cfg.recommended && !isCurrent
                    ? "border-primary/60 ring-1 ring-primary/20"
                    : "border-border",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-foreground">
                    {cfg.name}
                  </h3>

                  {isCurrent ? (
                    <span className="rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success">
                      Current plan
                    </span>
                  ) : cfg.recommended ? (
                    <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
                      Recommended
                    </span>
                  ) : null}
                </div>

                <div className="mt-4 flex items-baseline gap-1">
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

                  <Feature>{cfg.simultaneousCalls} simultaneous calls</Feature>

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
                    <div className="rounded-lg bg-muted/5 px-3 py-3 text-center text-xs font-medium text-muted">
                      You are currently on this plan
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
                  ) : isDowngrade ? (
                    <div className="rounded-lg bg-muted/5 px-3 py-3 text-center text-xs text-muted">
                      Downgrades aren&apos;t available. Contact support to
                      discuss changing your plan.
                    </div>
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

      {/* Trial information */}
      {trialAvailable && (
        <section className="flex items-start gap-3 rounded-2xl border border-border bg-muted/5 p-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <LuSparkles className="h-4 w-4" />
          </div>

          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-foreground">
              Try the assistant for 7 days
            </h3>

            <p className="text-sm leading-relaxed text-muted">
              The trial includes AI chat with up to 50 replies. Phone numbers
              and calls are not included. Billing starts automatically when the
              trial ends unless you subscribe earlier.
            </p>

            <p className="text-xs text-muted">
              A ₦50 card verification is made and refunded when the trial
              starts.
            </p>
          </div>
        </section>
      )}

      {/* Footer */}
      <footer className="flex flex-col gap-2 border-t border-border pt-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>Payments are securely processed by Paystack.</p>
        <p>
          Cancel anytime. Access continues until the end of the billing period.
        </p>
      </footer>
    </div>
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
    <Checkbox checked readOnly className="rounded-full" label={children} />
  );
}
