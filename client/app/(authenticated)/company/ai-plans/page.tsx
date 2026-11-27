"use client";

import { Suspense, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  AIPlansPage,
  type AgentPreview,
  type ListingPreview,
} from "@/components/billing/AIPlansPage";
import { loadCompanyDetails, loadCompanyListings } from "@/lib/ai-plans-data";

export default function CompanyAIPlansPage() {
  return (
    <Suspense fallback={null}>
      <CompanyAIPlans />
    </Suspense>
  );
}

function CompanyAIPlans() {
  const { user, companies, authLoading } = useAuth();

  const companyId =
    user && typeof user.companyId === "string"
      ? user.companyId
      : user?.companyId?._id;
  const company = companies.find((c) => c._id === companyId);

  const [loaded, setLoaded] = useState<{
    listings: ListingPreview[];
    agent: AgentPreview;
  } | null>(null);

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    Promise.all([
      loadCompanyListings(company._id),
      loadCompanyDetails(company._id),
    ])
      .then(([listings, agent]) => {
        if (!cancelled) setLoaded({ listings, agent });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ listings: [], agent: undefined as never });
      });
    return () => {
      cancelled = true;
    };
  }, [company?._id]);

  if (authLoading || !user) return null;

  if (!company) {
    return (
      <p className="p-6 text-sm text-muted">
        You&apos;re not part of a company yet.
      </p>
    );
  }

  const membership = company.team.find((m) => m.userId === user._id);
  const canManage =
    company.ownerId === user._id ||
    (membership?.role === "admin" &&
      membership.permissions.includes("manage_billing"));

  return (
    <AIPlansPage
      key={loaded ? "loaded" : "loading"}
      ownerType="company"
      ownerId={company._id}
      canManage={canManage}
      verified={company.verificationStatus === "verified"}
      breadcrumbs={[
        { href: "/company/dashboard", label: "Dashboard" },
        { label: "AI calling plans" },
      ]}
      listings={loaded?.listings}
      agent={loaded?.agent}
    />
  );
}
