import { createAdminBrowserClient } from "@/lib/supabase";

export type FirmTermsStatus = "draft" | "published" | "retired";
export type TermsChangeType = "minor" | "material";

export type FirmTermsRow = {
  id: string;
  version: string;
  status: FirmTermsStatus;
  changeType: TermsChangeType;
  body: string[];
  createdAt: string;
  publishedAt: string | null;
};

export async function fetchFirmTerms(): Promise<FirmTermsRow[]> {
  const supabase = createAdminBrowserClient();
  const { data, error } = await supabase.rpc("super_admin_list_firm_terms");
  if (error) throw new Error(error.message);

  return (data ?? []).map((r: Record<string, unknown>) => ({
    id: r.id as string,
    version: r.version as string,
    status: r.status as FirmTermsStatus,
    changeType: r.change_type as TermsChangeType,
    body: (r.body as string[]) ?? [],
    createdAt: r.created_at as string,
    publishedAt: (r.published_at as string | null) ?? null,
  }));
}

export async function createFirmTerms(
  version: string,
  body: string[],
  changeType: TermsChangeType,
  reason: string,
) {
  const supabase = createAdminBrowserClient();
  const { error } = await supabase.rpc("super_admin_create_firm_terms", {
    _version: version,
    _body: body,
    _change_type: changeType,
    _reason: reason,
  });
  if (error) throw new Error(error.message);
}

export async function publishFirmTerms(
  id: string,
  reason: string,
): Promise<number> {
  const supabase = createAdminBrowserClient();
  const { data, error } = await supabase.rpc("super_admin_publish_firm_terms", {
    _id: id,
    _reason: reason,
  });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}
