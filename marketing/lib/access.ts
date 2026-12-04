import { notFound, redirect } from "next/navigation";
import { getMarketingAccess, type MarketingAccess } from "@/lib/auth";

export async function requireMarketingRole(
  role: "partner" | "management",
  returnPath: string,
): Promise<MarketingAccess> {
  const access = await getMarketingAccess();
  if (!access) redirect(`/sign-in?next=${encodeURIComponent(returnPath)}`);

  const allowed = role === "partner" ? access.isPartner : access.isManagement;
  if (!allowed) notFound();

  return access;
}
