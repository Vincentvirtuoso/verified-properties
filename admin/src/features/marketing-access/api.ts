import { createAdminBrowserClient } from "@/lib/supabase";

export type MarketingRole = "partner" | "management";

export type MarketingRow = {
  kind: "invite" | "grant";
  id: string;
  email: string;
  name: string | null;
  role: MarketingRole;
  status: "pending" | "expired" | "active";
  createdAt: string;
  expiresAt: string | null;
};

type DbRow = {
  kind: "invite" | "grant";
  id: string;
  email: string;
  name: string | null;
  role: MarketingRole;
  status: "pending" | "expired" | "active";
  created_at: string;
  expires_at: string | null;
};

export async function fetchMarketingAccess(): Promise<MarketingRow[]> {
  const supabase = createAdminBrowserClient();
  const { data, error } = await supabase.rpc(
    "super_admin_list_marketing_access",
  );
  if (error) throw new Error(error.message);

  return ((data ?? []) as DbRow[]).map((r) => ({
    kind: r.kind,
    id: r.id,
    email: r.email,
    name: r.name,
    role: r.role,
    status: r.status,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
  }));
}

export async function revokeMarketingInvite(inviteId: string, reason: string) {
  const supabase = createAdminBrowserClient();
  const { error } = await supabase.rpc("super_admin_revoke_marketing_invite", {
    _invite_id: inviteId,
    _reason: reason,
  });
  if (error) throw new Error(error.message);
}

export async function revokeMarketingGrant(accessId: string, reason: string) {
  const supabase = createAdminBrowserClient();
  const { error } = await supabase.rpc("super_admin_revoke_marketing_access", {
    _access_id: accessId,
    _reason: reason,
  });
  if (error) throw new Error(error.message);
}
