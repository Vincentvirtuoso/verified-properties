import { createAdminBrowserClient } from "@/lib/supabase";

export type FirmStatus = "draft" | "listed" | "suspended";
export type VerificationStatus =
  | "unverified"
  | "pending"
  | "verified"
  | "rejected";

export type FirmRow = {
  id: string;
  name: string;
  slug: string;
  practiceAreas: string[];
  city: string | null;
  state: string | null;
  status: FirmStatus;
  verificationStatus: VerificationStatus;
  termsAcknowledged: boolean;
  staffCount: number;
  createdAt: string;
};

export type NewFirm = {
  name: string;
  slug: string;
  practiceAreas: string[];
  city: string;
  state: string;
  contactEmail: string;
  reason: string;
};

export async function fetchFirms(): Promise<FirmRow[]> {
  const supabase = createAdminBrowserClient();
  const { data, error } = await supabase.rpc("super_admin_list_firms");
  if (error) throw new Error(error.message);

  return (data ?? []).map((r: Record<string, unknown>) => ({
    id: r.id as string,
    name: r.name as string,
    slug: r.slug as string,
    practiceAreas: (r.practice_areas as string[]) ?? [],
    city: (r.city as string | null) ?? null,
    state: (r.state as string | null) ?? null,
    status: r.status as FirmStatus,
    verificationStatus: r.verification_status as VerificationStatus,
    termsAcknowledged: Boolean(r.terms_acknowledged),
    staffCount: Number(r.staff_count ?? 0),
    createdAt: r.created_at as string,
  }));
}

export async function createFirm(input: NewFirm): Promise<string> {
  const supabase = createAdminBrowserClient();
  const { data, error } = await supabase.rpc("super_admin_create_firm", {
    _name: input.name,
    _slug: input.slug,
    _practice_areas: input.practiceAreas,
    _city: input.city,
    _state: input.state,
    _contact_email: input.contactEmail,
    _reason: input.reason,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function setFirmStatus(
  firmId: string,
  status: FirmStatus,
  reason: string,
) {
  const supabase = createAdminBrowserClient();
  const { error } = await supabase.rpc("super_admin_set_firm_status", {
    _firm_id: firmId,
    _status: status,
    _reason: reason,
  });
  if (error) throw new Error(error.message);
}

export const EVIDENCE_BUCKET = "legal-firm-evidence";
export const EVIDENCE_MAX_BYTES = 10 * 1024 * 1024;
export const EVIDENCE_TYPES = ["application/pdf", "image/jpeg", "image/png"];

export type VerificationDecision = "verify" | "reject" | "unverify";

function safeFileName(name: string) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, 120);
}

export async function uploadFirmEvidence(
  firmId: string,
  files: File[],
): Promise<string[]> {
  const supabase = createAdminBrowserClient();
  const paths: string[] = [];

  for (const file of files) {
    if (!EVIDENCE_TYPES.includes(file.type)) {
      throw new Error(`${file.name}: only PDF, JPEG and PNG files are allowed`);
    }
    if (file.size > EVIDENCE_MAX_BYTES) {
      throw new Error(`${file.name}: larger than 10 MB`);
    }

    const path = `${firmId}/${Date.now()}-${safeFileName(file.name)}`;
    const { error } = await supabase.storage
      .from(EVIDENCE_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });

    if (error) throw new Error(`${file.name}: ${error.message}`);
    paths.push(path);
  }

  return paths;
}

export async function setFirmVerification(
  firmId: string,
  decision: VerificationDecision,
  reason: string,
  evidence: string[] = [],
) {
  const supabase = createAdminBrowserClient();
  const { error } = await supabase.rpc("super_admin_set_firm_verification", {
    _firm_id: firmId,
    _decision: decision,
    _reason: reason,
    _evidence: evidence,
  });
  if (error) throw new Error(error.message);
}
