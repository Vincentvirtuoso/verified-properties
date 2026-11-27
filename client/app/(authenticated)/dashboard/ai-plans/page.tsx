"use client";

import { Suspense, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import {
  AIPlansPage,
  type AgentPreview,
  type ListingPreview,
} from "@/components/billing/AIPlansPage";
import { RequireAgent } from "@/components/access/RouteGates";
import { loadAgentDetails, loadAgentListings } from "@/lib/ai-plans-data";

export default function AgentAIPlansPage() {
  return (
    <RequireAgent>
      <Suspense fallback={null}>
        <AgentAIPlans />
      </Suspense>
    </RequireAgent>
  );
}

function AgentAIPlans() {
  const { user, authLoading } = useAuth();
  const agentId = user?._id;

  const [loaded, setLoaded] = useState<{
    listings: ListingPreview[];
    agent: AgentPreview;
  } | null>(null);

  useEffect(() => {
    if (!agentId) return;
    let cancelled = false;
    loadAgentDetails(agentId)
      .then(async ({ companyIds, agent }) => {
        const listings = await loadAgentListings(agentId, companyIds);
        if (!cancelled) setLoaded({ listings, agent });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ listings: [], agent: undefined as never });
      });
    return () => {
      cancelled = true;
    };
  }, [agentId]);

  if (authLoading || !user) return null;

  return (
    <div className="p-4 sm:p-6">
      <AIPlansPage
        key={loaded ? "loaded" : "loading"}
        ownerType="agent"
        ownerId={user._id}
        canManage
        verified={user.agentProfile?.verificationStatus === "verified"}
        breadcrumbs={[
          { href: "/dashboard", label: "Dashboard" },
          { label: "AI calling plans" },
        ]}
        listings={loaded?.listings}
        agent={loaded?.agent}
      />
    </div>
  );
}
