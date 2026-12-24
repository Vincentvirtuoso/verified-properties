import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./client";
import type { Company, PopulatedProperty, PopulatedUser } from "../types";

export const PROPERTY_SELECT =
  "*, property_images(url, alt, sort_order, section), property_documents(id, document_type, title, file_url, uploaded_at, review_status, review_note)";

/* eslint-disable @typescript-eslint/no-explicit-any */
export function mapPropertyRow(
  row: any,
  owner: PopulatedUser,
): PopulatedProperty {
  const gallery = [...(row.property_images ?? [])]
    .sort((a: any, b: any) => a.sort_order - b.sort_order)
    .map((img: any) => ({
      url: img.url,
      alt: img.alt ?? undefined,
      section: img.section ?? "exterior",
    }));

  return {
    _id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description ?? undefined,
    category: row.category,
    type: row.property_type,
    features: row.features ?? [],
    ownerId: owner,
    ownerType: row.owner_type,
    tier: row.tier,
    activeBoostId: row.active_boost_id ?? undefined,
    listingPurpose: row.listing_purpose,
    status: row.status,
    price: Number(row.price),
    currency: row.currency,
    negotiable: row.negotiable,
    discount: row.discount ?? undefined,
    location: {
      address: row.address,
      city: row.city,
      state: row.state,
      country: row.country,
      coordinates:
        row.latitude != null && row.longitude != null
          ? { lat: row.latitude, lng: row.longitude }
          : undefined,
    },
    bedrooms: row.bedrooms,
    bathrooms: Number(row.bathrooms),
    area: Number(row.area),
    image: gallery[0]?.url,
    gallery,
    // Pasted links are no longer shown; videos are reviewed and posted by Affilhomes.
    videoLinks: [],
    reviewStatus: row.review_status ?? "none",
    reviewNote: row.review_note ?? undefined,
    documents: (row.property_documents ?? []).map((d: any) => ({
      id: d.id,
      type: d.document_type,
      title: d.title ?? undefined,
      fileUrl: d.file_url,
      uploadedAt: d.uploaded_at,
      reviewStatus: d.review_status ?? undefined,
      reviewNote: d.review_note ?? undefined,
    })),
    boostEndsAt: row.boost_ends_at ?? null,
    totalInquiries: row.total_inquiries,
    totalClosedDeals: row.total_closed_deals,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    companyId: row.company_id ?? null,
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function fetchMyListings(
  owner: PopulatedUser,
  client?: SupabaseClient,
): Promise<PopulatedProperty[]> {
  const supabase = client ?? createClient();

  const { data, error } = await supabase
    .from("properties")
    .select(PROPERTY_SELECT)
    .eq("owner_id", owner._id)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const rows = data ?? [];
  const companyIds = [
    ...new Set(rows.map((r) => r.company_id).filter(Boolean)),
  ] as string[];

  const companyMap = new Map<string, Company>();
  if (companyIds.length > 0) {
    const { data: companies, error: companyError } = await supabase.rpc(
      "get_public_listing_companies",
      { _company_ids: companyIds },
    );
    if (companyError) throw companyError;
    for (const c of companies ?? []) {
      companyMap.set(c.id, {
        _id: c.id,
        name: c.name,
        slug: c.slug,
        logo: c.logo ?? undefined,
        type: c.type,
        verificationStatus: c.verification_status,
        contactEmail: c.contact_email,
        contactPhone: c.contact_phone ?? undefined,
        whatsappNumber: c.whatsapp_number ?? undefined,
        team: [],
      } as unknown as Company);
    }
  }

  return rows.map((row) => ({
    ...mapPropertyRow(row, owner),
    company: row.company_id ? (companyMap.get(row.company_id) ?? null) : null,
  }));
}

export function slugifyTitle(title: string) {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${base || "property"}-${Math.random().toString(36).slice(2, 8)}`;
}
