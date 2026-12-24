import type { Company, CompanyPermission } from "@affilhomes/shared/types";

export const ADMIN_PERMISSIONS: CompanyPermission[] = [
  "manage_listings",
  "manage_members",
  "view_analytics",
];

export function hasCompanyPermission(
  company: Company | undefined,
  userId: string | undefined,
  perm: CompanyPermission,
): boolean {
  if (!company || !userId) return false;
  if (company.ownerId === userId) return true;

  const member = company.team.find((m) => m.userId === userId);
  if (!member) return false;
  if (member.permissions.includes(perm)) return true;
  return member.role === "admin" && ADMIN_PERMISSIONS.includes(perm);
}
