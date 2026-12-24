"use client";

import { useMemo } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { hasCompanyPermission } from "@/lib/company-permissions";
import type { CompanyPermission } from "@affilhomes/shared/types";

/**
 * The company to show. With an explicit ID, returns only that company
 * (no fallback, so the page can't show the wrong one). Without one,
 * returns the user's primary company, or their first.
 */
export function useCompany(companyId?: string) {
  const { user, companies } = useAuth();

  return useMemo(() => {
    if (companyId) return companies.find((c) => c._id === companyId);

    const primaryId =
      typeof user?.companyId === "string"
        ? user.companyId
        : user?.companyId?._id;
    return companies.find((c) => c._id === primaryId) ?? companies[0];
  }, [companies, companyId, user?.companyId]);
}

/**
 * The company plus what the signed-in user can do in it.
 * Use `can("view_analytics")` for permission checks, and `isAdmin`
 * or `isOwner` for role-level checks.
 */
export function useCompanyAccess(companyId?: string) {
  const { user } = useAuth();
  const company = useCompany(companyId);
  const userId = user?._id;

  return useMemo(() => {
    const isOwner = !!company && company.ownerId === userId;
    const member = company?.team.find((m) => m.userId === userId);

    return {
      company,
      isOwner,
      isMember: isOwner || !!member,
      isAdmin: isOwner || member?.role === "admin",
      can: (perm: CompanyPermission) =>
        hasCompanyPermission(company, userId, perm),
    };
  }, [company, userId]);
}
