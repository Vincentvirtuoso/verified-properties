import type { MyIdentityDocument } from "@affilhomes/shared/supabase";
import type { IdentityStatus } from "./verification.types";

export function deriveIdentityStatus(
  docs: MyIdentityDocument[],
): IdentityStatus {
  if (docs.some((d) => d.status === "approved")) return "verified";
  if (docs.some((d) => d.status === "pending")) return "pending";
  if (docs.some((d) => d.status === "more_info")) return "more_info";
  if (docs.some((d) => d.status === "rejected")) return "rejected";
  return "unverified";
}
