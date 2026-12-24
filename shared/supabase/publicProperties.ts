import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./client";
import { mapPropertyRow } from "./properties";
import { fetchPublicVideoIds } from "./moderation";
import type {
  Company,
  ListingDiscount,
  PopulatedProperty,
  PopulatedUser,
} from "../types";

/**
 * Public (visitor-facing) property reads.
 * RLS only returns status = 'active' rows to visitors. Owner details and
 * document types come from the security-definer functions in
 * 007_public_listings.sql, which expose safe fields only.
 */

const PUBLIC_PROPERTY_SELECT = "*, property_images(url, alt, sort_order)";

export const BOOST_BONUS_DAYS = 14;

/** Same ranking as public_listing_ids: created_at, plus the boost bonus while a boost is live. */
export function rankingTime(p: PopulatedProperty, now: number): number {
  const created = p.createdAt ? new Date(p.createdAt).getTime() : 0;
  const boosted = !!p.boostEndsAt && new Date(p.boostEndsAt).getTime() > now;
  return created + (boosted ? BOOST_BONUS_DAYS * 86_400_000 : 0);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function mapPublicOwner(row: any): PopulatedUser {
  return {
    _id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone ?? undefined,
    whatsappNumber: row.whatsapp_number ?? undefined,
    avatar: row.avatar ?? undefined,
    activeRole: row.active_role,
    roles: [row.active_role],
    isEmailVerified: true,
    isPhoneVerified: false,
    agentProfile: row.agent_sub_role
      ? {
          subRole: row.agent_sub_role,
          logo: row.agent_logo ?? undefined,
          verificationStatus: row.agent_verification_status,
          activeListings: 0,
          activeBoostedListings: 0,
        }
      : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.created_at),
  } as unknown as PopulatedUser;
}

function mapPublicCompany(row: any): Company {
  return {
    _id: row.id,
    name: row.name,
    slug: row.slug,
    logo: row.logo ?? undefined,
    type: row.type,
    verificationStatus: row.verification_status,
    contactEmail: row.contact_email,
    contactPhone: row.contact_phone ?? undefined,
    whatsappNumber: row.whatsapp_number ?? undefined,
    team: [],
  } as unknown as Company;
}

const unknownOwner = (id: string): PopulatedUser =>
  ({
    _id: id,
    name: "Vetting Properties member",
    email: "",
    roles: [],
    activeRole: "agent",
    isEmailVerified: false,
    isPhoneVerified: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as unknown as PopulatedUser;

async function hydrate(
  supabase: SupabaseClient,
  rows: any[],
): Promise<PopulatedProperty[]> {
  if (rows.length === 0) return [];

  const ownerIds = [...new Set(rows.map((r) => r.owner_id))];
  const companyIds = [
    ...new Set(rows.map((r) => r.company_id).filter(Boolean)),
  ] as string[];
  const propertyIds = rows.map((r) => r.id);

  const [owners, docs, companies] = await Promise.all([
    supabase.rpc("get_public_listing_owners", { _owner_ids: ownerIds }),
    supabase.rpc("get_public_listing_document_types", {
      _property_ids: propertyIds,
    }),
    companyIds.length > 0
      ? supabase.rpc("get_public_listing_companies", {
          _company_ids: companyIds,
        })
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (owners.error) throw owners.error;
  if (docs.error) throw docs.error;
  if (companies.error) throw companies.error;

  const videoMap = await fetchPublicVideoIds(
    rows.map((r) => r.id),
    supabase,
  );

  const ownerMap = new Map<string, PopulatedUser>(
    (owners.data ?? []).map((o: any) => [o.id, mapPublicOwner(o)]),
  );
  const companyMap = new Map<string, Company>(
    (companies.data ?? []).map((c: any) => [c.id, mapPublicCompany(c)]),
  );
  const docMap = new Map<string, any[]>();
  for (const d of docs.data ?? []) {
    const list = docMap.get(d.property_id) ?? [];
    list.push({ ...d, file_url: "" });
    docMap.set(d.property_id, list);
  }

  return rows.map((row) => ({
    ...mapPropertyRow(
      { ...row, property_documents: docMap.get(row.id) ?? [] },
      ownerMap.get(row.owner_id) ?? unknownOwner(row.owner_id),
    ),
    videoLinks: videoMap.get(row.id) ?? [],
    company: row.company_id ? (companyMap.get(row.company_id) ?? null) : null,
  }));
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** All active listings, newest first. */
/**
 * Active listings, newest first, with boosted listings given a head start.
 * boostBonusDays: how many days newer a boosted listing ranks. 0 turns boosts off.
 */
export async function fetchActiveProperties(
  options: {
    tier?: "featured" | "standard";
    limit?: number;
    offset?: number;
    boostBonusDays?: number;
  } = {},
  client?: SupabaseClient,
): Promise<PopulatedProperty[]> {
  const supabase = client ?? createClient();
  const limit = options.limit ?? 50;

  const { data: idRows, error } = await supabase.rpc("public_listing_ids", {
    _boost_bonus_days: options.boostBonusDays ?? BOOST_BONUS_DAYS,
    _tier: options.tier ?? null,
    _limit: limit,
    _offset: options.offset ?? 0,
  });
  if (error) throw error;

  const ids: string[] = (idRows ?? []).map((r: { id: string }) => r.id);
  if (ids.length === 0) return [];

  const rows = await fetchActivePropertiesByIds(ids, supabase);

  const position = new Map<string, number>(
    ids.map((id: string, i: number) => [id, i]),
  );
  return rows.sort(
    (a, b) =>
      (position.get(a._id) ?? Number.MAX_SAFE_INTEGER) -
      (position.get(b._id) ?? Number.MAX_SAFE_INTEGER),
  );
}

/** Featured listings for the homepage, in admin-set order, skipping expired ones. */
export type FeaturedProperty = PopulatedProperty & {
  featuredUntil: string | null;
};

export async function fetchFeaturedProperties(
  client?: SupabaseClient,
): Promise<PopulatedProperty[]> {
  const supabase = client ?? createClient();
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from("properties")
    .select(PUBLIC_PROPERTY_SELECT)
    .eq("status", "active")
    .eq("review_status", "approved")
    .eq("tier", "featured")
    .or(`featured_until.is.null,featured_until.gt.${nowIso}`)
    .order("featured_position", { ascending: true })
    .limit(8);

  if (error) throw error;
  return hydrate(supabase, data ?? []);
}

export async function fetchDealProperties(
  client?: SupabaseClient,
): Promise<PopulatedProperty[]> {
  const supabase = client ?? createClient();
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from("properties")
    .select(PUBLIC_PROPERTY_SELECT)
    .eq("status", "active")
    .eq("review_status", "approved")
    .not("discount_ends_at", "is", null)
    .gt("discount_ends_at", nowIso)
    .order("discount_ends_at", { ascending: true })
    .limit(12);

  if (error) throw error;
  const rows = await hydrate(supabase, data ?? []);

  return rows
    .filter((p) => isDealActive(p.discount))
    .sort(
      (a, b) =>
        Date.parse(a.discount!.endsAt!) - Date.parse(b.discount!.endsAt!),
    );
}
export async function fetchServerTime(
  client?: SupabaseClient,
): Promise<number> {
  const supabase = client ?? createClient();
  const { data, error } = await supabase.rpc("get_server_time");
  if (error) throw error;
  return new Date(data as string).getTime();
}
export type FeaturedCampaign = {
  endsAt: string | null;
  serverOffsetMs: number;
};

/** Campaign deadline plus server clock offset, for the countdown. */
export async function fetchFeaturedCampaign(
  client?: SupabaseClient,
): Promise<FeaturedCampaign> {
  const supabase = client ?? createClient();
  const clientBefore = Date.now();
  const { data, error } = await supabase.rpc("get_featured_campaign");
  const clientAfter = Date.now();
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { endsAt: null, serverOffsetMs: 0 };

  // Assume the server stamped its time halfway through the round trip.
  const midpoint = (clientBefore + clientAfter) / 2;
  return {
    endsAt: row.ends_at,
    serverOffsetMs: new Date(row.server_now).getTime() - midpoint,
  };
}

/** Active listings with the given IDs (order not guaranteed). */
export async function fetchActivePropertiesByIds(
  ids: string[],
  client?: SupabaseClient,
): Promise<PopulatedProperty[]> {
  if (ids.length === 0) return [];
  const supabase = client ?? createClient();
  const { data, error } = await supabase
    .from("properties")
    .select(PUBLIC_PROPERTY_SELECT)
    .eq("status", "active")
    .in("id", ids);
  if (error) throw error;
  return hydrate(supabase, data ?? []);
}

/** One active listing by slug, or null. */
export async function fetchPropertyBySlug(
  slug: string,
  client?: SupabaseClient,
): Promise<PopulatedProperty | null> {
  const supabase = client ?? createClient();
  const { data, error } = await supabase
    .from("properties")
    .select(PUBLIC_PROPERTY_SELECT)
    .eq("status", "active")
    .eq("slug", slug.toLowerCase())
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  const [property] = await hydrate(supabase, [data]);
  return property;
}

/**
 * Active listings similar to a given one: same category and city first,
 * then same category elsewhere to fill the remaining slots.
 * Used on the unavailable-listing page; excludes the listing being viewed.
 */
export async function fetchSimilarProperties(
  {
    category,
    city,
    excludeId,
    limit = 3,
  }: {
    category: string;
    city: string;
    excludeId: string;
    limit?: number;
  },
  client?: SupabaseClient,
): Promise<PopulatedProperty[]> {
  const supabase = client ?? createClient();

  const activeBase = (take: number) =>
    supabase
      .from("properties")
      .select(PUBLIC_PROPERTY_SELECT)
      .eq("status", "active")
      .neq("id", excludeId)
      .order("created_at", { ascending: false })
      .limit(take);

  const { data: nearby, error: nearbyError } = await activeBase(limit)
    .eq("category", category)
    .eq("city", city);
  if (nearbyError) throw nearbyError;

  let rows = nearby ?? [];
  const remaining = limit - rows.length;

  if (remaining > 0) {
    let fillQuery = activeBase(remaining).eq("category", category);
    if (rows.length > 0) {
      fillQuery = fillQuery.not(
        "id",
        "in",
        `(${rows.map((r) => r.id).join(",")})`,
      );
    }
    const { data: fill, error: fillError } = await fillQuery;
    if (fillError) throw fillError;
    rows = rows.concat(fill ?? []);
  }

  if (rows.length === 0) return [];
  return hydrate(supabase, rows);
}

/** Home page counters, computed from active listings. */
export async function fetchPublicStats(client?: SupabaseClient) {
  const supabase = client ?? createClient();
  const { data, error } = await supabase
    .from("properties")
    .select("city, owner_id")
    .eq("status", "active");

  if (error) throw error;
  const rows = data ?? [];
  return {
    totalProperties: rows.length,
    cities: new Set(rows.map((r) => r.city)).size,
    owners: new Set(rows.map((r) => r.owner_id)).size,
  };
}
function isDealActive(discount: ListingDiscount | null | undefined): unknown {
  throw new Error("Function not implemented.");
}
