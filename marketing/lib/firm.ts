import { notFound, redirect } from "next/navigation";
import { createMarketingServerClient, getCurrentUser } from "./auth";

export type FirmRecord = {
  id: string;
  name: string;
  status: "draft" | "listed" | "suspended";
  terms_version: string | null;
  terms_acknowledged_at: string | null;
};

export async function requireFirmAccess(): Promise<{
  email: string;
  firms: FirmRecord[];
}> {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in?next=/firm");

  const supabase = await createMarketingServerClient();

  const { data: allowed } = await supabase.rpc("has_marketing_role", {
    _role: "firm",
  });
  if (allowed !== true) notFound();

  const { data, error } = await supabase
    .from("legal_firms")
    .select("id, name, status, terms_version, terms_acknowledged_at")
    .order("name");

  if (error || !data || data.length === 0) notFound();

  return { email: user.email ?? "your account", firms: data as FirmRecord[] };
}

export type PublishedTerms = { version: string; body: string[] };

export async function getPublishedFirmTerms(): Promise<PublishedTerms | null> {
  const supabase = await createMarketingServerClient();
  const { data, error } = await supabase.rpc("get_published_firm_terms");
  if (error || !data || data.length === 0) return null;
  return { version: data[0].version, body: data[0].body };
}