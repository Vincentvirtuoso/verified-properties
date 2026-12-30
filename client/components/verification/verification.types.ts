export type Tone = "neutral" | "pending" | "success" | "danger";
export type AppealType = "verification" | "identity_document" | "suspension";
export type IdentityStatus =
  | "verified"
  | "pending"
  | "rejected"
  | "more_info"
  | "unverified";

export const TONE: Record<Tone, string> = {
  neutral: "bg-muted/30 text-muted",
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  success: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  danger: "bg-destructive/10 text-destructive",
};

export const ID_STATUS: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Waiting for review", tone: "pending" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  more_info: { label: "More info needed", tone: "pending" },
};

export const AGENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  unverified: { label: "Not verified", tone: "neutral" },
  pending: { label: "Under review", tone: "pending" },
  verified: { label: "Verified", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  more_info: { label: "More info needed", tone: "pending" },
};

export const IDENTITY_STATUS_LABEL: Record<
  IdentityStatus,
  { label: string; tone: Tone }
> = {
  verified: { label: "Verified", tone: "success" },
  pending: { label: "Under review", tone: "pending" },
  rejected: { label: "Rejected", tone: "danger" },
  more_info: { label: "More info needed", tone: "pending" },
  unverified: { label: "Not verified", tone: "neutral" },
};
