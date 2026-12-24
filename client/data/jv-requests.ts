export type JvStrategy =
  | "equity_partnership"
  | "revenue_share"
  | "co_development"
  | "developer_financed";
export type JvRequestStatus = "open" | "matched" | "closed" | "withdrawn";
export type JvResponseStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "withdrawn";

export const STRATEGY_LABELS: Record<JvStrategy, string> = {
  equity_partnership: "Equity partnership",
  revenue_share: "Revenue share",
  co_development: "Co-development",
  developer_financed: "Developer-financed",
};

export const REQUEST_TYPES = [
  "Land partnership",
  "Project co-funding",
  "Joint development",
  "Other",
] as const;

export interface JvResponseRecord {
  id: string;
  requestId: string;
  subscriberId: string;
  message: string;
  status: JvResponseStatus;
  createdAt: string;
  revealedAt?: string;
}

export interface JvRequestRecord {
  id: string;
  posterId: string;
  area: string;
  requestType: string;
  budgetMin: number;
  budgetMax: number;
  strategyPreference: JvStrategy;
  description: string;
  status: JvRequestStatus;
  createdAt: string;
  updatedAt?: string | null;
  responses: JvResponseRecord[];
}

export interface JvProfile {
  name: string;
  email: string;
  phone: string;
  verified: boolean;
}

export interface JvThreadMessage {
  id: string;
  senderId: string;
  text: string;
  sentAt: string;
}
