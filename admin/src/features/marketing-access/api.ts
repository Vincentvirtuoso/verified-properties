import { createAdminBrowserClient } from "@/lib/supabase";

export type MarketingRole = "partner" | "management" | "firm";

export type MarketingRow = {
  kind: "invite" | "grant";
  id: string;
  email: string;
  name: string | null;
  role: MarketingRole;
  status: "pending" | "expired" | "active";
  createdAt: string;
  expiresAt: string | null;
  firmName: string | null;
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
  firm_name: string | null;
};

export type FirmOption = { id: string; name: string };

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
    firmName: r.firm_name,
  }));
}

export async function fetchFirmOptions(): Promise<FirmOption[]> {
  const supabase = createAdminBrowserClient();
  const { data, error } = await supabase
    .from("legal_firms")
    .select("id, name")
    .neq("status", "suspended")
    .order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as FirmOption[];
}

export async function revokeMarketingGrant(accessId: string, reason: string) {
  const supabase = createAdminBrowserClient();
  const { error } = await supabase.rpc("super_admin_revoke_marketing_access", {
    _access_id: accessId,
    _reason: reason,
  });
  if (error) throw new Error(error.message);
}
