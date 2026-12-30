import { LuShieldAlert } from "react-icons/lu";
import type { IdentityStatus } from "./verification.types";

export function PrereqNotice({
  identityStatus,
}: {
  identityStatus: IdentityStatus;
}) {
  const message =
    identityStatus === "pending"
      ? "Your government ID is under review. Once it's approved you can request agent verification."
      : identityStatus === "rejected"
        ? "Your government ID was rejected. Re-upload a valid ID in the Identity verification card above to continue."
        : identityStatus === "more_info"
          ? "We need a bit more info about your government ID. Check the Identity verification card above."
          : "Upload and get your government ID approved in the Identity verification card above before requesting agent verification.";

  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 px-3.5 py-3 text-sm">
      <LuShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="space-y-0.5">
        <p className="font-medium text-foreground">
          Approved government ID required
        </p>
        <p className="text-muted">{message}</p>
      </div>
    </div>
  );
}
