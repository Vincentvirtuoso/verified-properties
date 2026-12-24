/* ============================================================
 * JV API (Supabase)
 * Every call goes to an RPC or an edge function. Access, redaction,
 * ownership and read-only rules are enforced in Postgres.
 * The `viewer` argument stays so pages don't change. The server
 * ignores it and derives the user from the session.
 * ============================================================ */

import { supabase } from "@affilhomes/shared/supabase/client";
import type { JvPlanId } from "@/data/jv-plans";
import type { JvStrategy } from "@/data/jv-requests";

/* ---------- Types ---------- */

export type JvViewer = { id: string; role: "viewer" | "agent" | "company" };

export class JvApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface JvRequestPayload {
  area: string;
  requestType: string;
  budgetMin: number;
  budgetMax: number;
  strategyPreference: JvStrategy;
  description: string;
}

export type NewJvRequestInput = JvRequestPayload;

export type ReadOnlyReason = "request_closed" | "inactive";
export type JvAccessReason =
  | "subscribed"
  | "not_subscribed"
  | "not_eligible"
  | "role_not_eligible";

export interface JvRequestPublic {
  id: string;
  posterLabel: "Verified poster" | "Unverified poster";
  area: string;
  requestType: string;
  budgetMin: number;
  budgetMax: number;
  strategyPreference: JvStrategy;
  description: string;
  createdAt: string;
  alreadyResponded: boolean;
}

export interface JvResponseOwn {
  id: string;
  message: string;
  status: "pending" | "accepted" | "declined" | "withdrawn";
  createdAt: string;
  contact?: { name: string; email: string; phone: string };
}

export interface JvRequestOwn {
  id: string;
  area: string;
  requestType: string;
  budgetMin: number;
  budgetMax: number;
  strategyPreference: JvStrategy;
  description: string;
  status: "open" | "matched" | "closed" | "withdrawn";
  createdAt: string;
  updatedAt: string | null;
  nextEditAt: string | null;
  posterVerified: boolean;
  responses: JvResponseOwn[];
}

export interface JvThreadSummary {
  id: string;
  requestTitle: string;
  counterpartName: string;
  lastMessagePreview: string;
  lastActivityAt: string;
  readOnly: boolean;
  readOnlyReason?: ReadOnlyReason;
}

export interface JvThreadDetail {
  id: string;
  requestTitle: string;
  counterpart: { name: string; email: string; phone: string };
  messages: {
    id: string;
    text: string;
    sentAt: string;
    isMine: boolean;
    senderName: string;
  }[];
  readOnly: boolean;
  readOnlyReason?: ReadOnlyReason;
}

/* ---------- Constants ---------- */

export const THREAD_INACTIVITY_DAYS = 90;
export const EDIT_COOLDOWN_HOURS = 5;

/* ---------- Viewer and formatting ---------- */

export function toJvViewer(user: {
  _id: string;
  activeRole?: unknown;
}): JvViewer {
  const role = String(user.activeRole ?? "").toLowerCase();
  return {
    id: user._id,
    role: role === "agent" || role === "company" ? role : "viewer",
  };
}

export const formatNaira = (n: number) => `₦${n.toLocaleString("en-NG")}`;

export const formatJvDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

/* ---------- Error and transport helpers ---------- */

// Keys match the RAISE EXCEPTION messages in the migrations.
const RPC_ERRORS: Record<string, { status: number; message: string }> = {
  not_authenticated: { status: 401, message: "Please sign in." },
  subscription_required: {
    status: 403,
    message: "An active subscription is required.",
  },
  not_eligible: {
    status: 403,
    message: "Verify your account to use JV requests.",
  },
  billing_not_allowed: {
    status: 403,
    message: "Only the company owner or a billing admin can do this.",
  },
  not_found: {
    status: 404,
    message: "We couldn't find that. It may have been removed.",
  },
  not_poster: { status: 403, message: "Only the poster can do this." },
  not_participant: {
    status: 403,
    message: "You are not part of this conversation.",
  },
  own_request: {
    status: 403,
    message: "You can't respond to your own request.",
  },
  same_company: {
    status: 403,
    message: "Members of the posting company can't respond to its requests.",
  },
  request_not_open: { status: 409, message: "This request is no longer open." },
  request_already_closed: {
    status: 409,
    message: "This request is already closed.",
  },
  already_responded: {
    status: 409,
    message: "You have already responded to this request.",
  },
  response_not_pending: {
    status: 409,
    message: "This response has already been handled.",
  },
  accept_first: {
    status: 409,
    message: "Accept a response before declining the others.",
  },
  thread_read_only: { status: 409, message: "This conversation is read-only." },
  edit_cooldown: {
    status: 429,
    message: "This request was edited recently. Try again later.",
  },
  invalid_status: { status: 400, message: "Invalid status." },
};

function toApiError(error: { message?: string; code?: string }): JvApiError {
  const mapped = RPC_ERRORS[error.message?.trim() ?? ""];
  if (mapped) return new JvApiError(mapped.status, mapped.message);
  // Postgres check violations (for example, a description that's too short).
  if (error.code === "23514") {
    return new JvApiError(
      400,
      "Some fields are invalid. Check the form and try again.",
    );
  }
  return new JvApiError(500, "Something went wrong. Try again.");
}

async function rpc<T>(
  name: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw toApiError(error);
  return data as T;
}

async function invokeFunction<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, {
    body: body as Record<string, unknown>,
  });
  if (!error) return data as T;

  const response = (error as { context?: Response }).context;
  const payload = await response?.json().catch(() => null);
  throw new JvApiError(
    response?.status ?? 500,
    payload?.error ?? "Something went wrong. Try again.",
  );
}

/* ---------- Access ---------- */

export async function getJvAccess(
  _viewer: JvViewer,
): Promise<{ canBrowse: boolean; reason: JvAccessReason }> {
  const res = await rpc<{
    canBrowse: boolean;
    reason: JvAccessReason;
    expiresAt: string | null;
  }>("jv_my_access");
  return { canBrowse: res.canBrowse, reason: res.reason };
}

export async function getJvSubscription(
  _viewer: JvViewer,
): Promise<{ status: "active"; expiresAt: string } | null> {
  const res = await rpc<{ expiresAt: string | null }>("jv_my_access");
  return res.expiresAt ? { status: "active", expiresAt: res.expiresAt } : null;
}

/* ---------- Subscriber view ---------- */

export async function listOpenJvRequests(
  _viewer: JvViewer,
): Promise<JvRequestPublic[]> {
  return rpc<JvRequestPublic[]>("jv_list_open_requests");
}

export async function respondToJvRequest(
  _viewer: JvViewer,
  requestId: string,
  message: string,
): Promise<void> {
  await rpc("jv_respond", { p_request_id: requestId, p_message: message });
}

/* ---------- Poster view ---------- */

export async function listMyJvRequests(
  _viewer: JvViewer,
): Promise<JvRequestOwn[]> {
  return rpc<JvRequestOwn[]>("jv_list_my_requests");
}

export async function getMyJvRequest(
  viewer: JvViewer,
  id: string,
): Promise<JvRequestOwn> {
  const found = (await listMyJvRequests(viewer)).find((r) => r.id === id);
  if (!found)
    throw new JvApiError(404, "Request not found or you do not have access.");
  return found;
}

export async function createJvRequest(
  _viewer: JvViewer,
  input: NewJvRequestInput,
): Promise<string> {
  return rpc<string>("jv_create_request", {
    p_area: input.area,
    p_request_type: input.requestType,
    p_budget_min: input.budgetMin,
    p_budget_max: input.budgetMax,
    p_strategy: input.strategyPreference,
    p_description: input.description,
  });
}

export async function updateJvRequest(
  viewer: JvViewer,
  id: string,
  payload: JvRequestPayload,
): Promise<JvRequestOwn> {
  await rpc("jv_update_request", {
    p_id: id,
    p_area: payload.area,
    p_request_type: payload.requestType,
    p_budget_min: payload.budgetMin,
    p_budget_max: payload.budgetMax,
    p_strategy: payload.strategyPreference,
    p_description: payload.description,
  });
  return getMyJvRequest(viewer, id);
}

export async function setJvRequestStatus(
  _viewer: JvViewer,
  requestId: string,
  status: "closed" | "withdrawn",
): Promise<void> {
  await rpc("jv_set_request_status", { p_id: requestId, p_status: status });
}

/* ---------- Responses ---------- */

export async function acceptJvResponse(
  _viewer: JvViewer,
  responseId: string,
): Promise<void> {
  await rpc("jv_accept_response", { p_response_id: responseId });
}

export async function declineJvResponse(
  _viewer: JvViewer,
  responseId: string,
): Promise<void> {
  await rpc("jv_decline_response", { p_response_id: responseId });
}

export async function declineOtherJvResponses(
  _viewer: JvViewer,
  requestId: string,
): Promise<number> {
  return rpc<number>("jv_decline_other_responses", { p_request_id: requestId });
}

/* ---------- Threads ---------- */

// Lapsed subscribers keep access to their accepted threads. The RPC doesn't check subscription.
export async function listMyJvThreads(
  _viewer: JvViewer,
): Promise<JvThreadSummary[]> {
  return rpc<JvThreadSummary[]>("jv_list_my_threads");
}

export async function getJvThread(
  _viewer: JvViewer,
  threadId: string,
): Promise<JvThreadDetail> {
  return rpc<JvThreadDetail>("jv_get_thread", { p_response_id: threadId });
}

export async function sendJvMessage(
  _viewer: JvViewer,
  threadId: string,
  text: string,
): Promise<void> {
  await rpc("jv_send_message", { p_response_id: threadId, p_content: text });
}

// Calls onChange when a new message lands in this thread. RLS limits events to participants.
// Returns an unsubscribe function for useEffect cleanup.
export function subscribeToJvThread(
  threadId: string,
  onChange: () => void,
): () => void {
  const channel = supabase
    .channel(`jv-thread-${threadId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "jv_messages",
        filter: `response_id=eq.${threadId}`,
      },
      () => onChange(),
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/* ---------- Checkout ---------- */

export type JvOwner = { ownerType: "agent" | "company"; ownerId: string };

// Returns the Paystack checkout URL. The server checks eligibility and billing rights.
export async function startJvCheckout(
  owner: JvOwner,
  planId: JvPlanId,
): Promise<string> {
  const res = await invokeFunction<{ url: string }>("jv-paystack-start", {
    ownerType: owner.ownerType,
    ownerId: owner.ownerId,
    planId,
  });
  return res.url;
}

// Confirms a payment with Paystack and activates access if the webhook hasn't already.
// Returns "activated", "already_paid", "pending", or a failure code.
export async function verifyJvPurchase(reference: string): Promise<string> {
  const res = await invokeFunction<{ status: string }>(
    "paystack-verify-subscription",
    { reference },
  );
  return res.status;
}
