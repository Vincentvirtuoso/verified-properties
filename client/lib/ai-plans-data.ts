import { createClient } from "@affilhomes/shared/supabase/client";
import type {
  AgentPreview,
  ListingPreview,
} from "@/components/billing/AIPlansPage";

const LISTING_COLUMNS = "id,title,price,currency,bedrooms,city,state";

const PLACEHOLDER_AGENT: AgentPreview = {
  name: "[Agent name]",
  role: "[Role]",
  companyName: "[Company name]",
};

type RawListing = {
  id: string;
  title: string;
  price: number | string | null;
  bedrooms: number | null;
  city: string | null;
  state: string | null;
};

function toListing(r: RawListing): ListingPreview {
  return {
    id: r.id,
    title: r.title,
    priceNaira: r.price == null ? null : Number(r.price),
    bedrooms: r.bedrooms,
    location: [r.city, r.state].filter(Boolean).join(", ") || null,
    available: true,
  };
}

export async function loadCompanyListings(
  companyId: string,
): Promise<ListingPreview[]> {
  const { data, error } = await createClient()
    .from("properties")
    .select(LISTING_COLUMNS)
    .eq("company_id", companyId)
    .eq("status", "active")
    .eq("review_status", "approved")
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return ((data ?? []) as RawListing[]).map(toListing);
}

export async function loadAgentListings(
  agentId: string,
  companyIds: string[],
): Promise<ListingPreview[]> {
  const own = `and(company_id.is.null,owner_id.eq.${agentId},owner_type.eq.agent)`;
  const orClause =
    companyIds.length > 0
      ? `${own},company_id.in.(${companyIds.join(",")})`
      : own;

  const { data, error } = await createClient()
    .from("properties")
    .select(LISTING_COLUMNS)
    .eq("status", "active")
    .eq("review_status", "approved")
    .or(orClause)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return ((data ?? []) as RawListing[]).map(toListing);
}

export async function loadCompanyDetails(
  companyId: string,
): Promise<AgentPreview> {
  const supabase = createClient();
  const [{ data: cfg }, { data: company }] = await Promise.all([
    supabase
      .from("ai_assistant_configs")
      .select("assistant_name")
      .eq("owner_type", "company")
      .eq("owner_id", companyId)
      .maybeSingle(),
    supabase.from("companies").select("name").eq("id", companyId).maybeSingle(),
  ]);

  return {
    name: cfg?.assistant_name ?? PLACEHOLDER_AGENT.name,
    role: PLACEHOLDER_AGENT.role,
    companyName: company?.name ?? PLACEHOLDER_AGENT.companyName,
  };
}

export async function loadAgentDetails(agentId: string): Promise<{
  companyIds: string[];
  agent: AgentPreview;
}> {
  const supabase = createClient();
  const [{ data: profile }, { data: cfg }, { data: memberships }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("name, agent_profile")
        .eq("id", agentId)
        .maybeSingle(),
      supabase
        .from("ai_assistant_configs")
        .select("assistant_name")
        .eq("owner_type", "agent")
        .eq("owner_id", agentId)
        .maybeSingle(),
      supabase
        .from("company_members")
        .select("company_id")
        .eq("user_id", agentId),
    ]);

  const companyIds = (memberships ?? []).map((m) => m.company_id as string);

  let companyName = PLACEHOLDER_AGENT.companyName;
  if (companyIds.length > 0) {
    const { data: company } = await supabase
      .from("companies")
      .select("name")
      .eq("id", companyIds[0])
      .maybeSingle();
    companyName = company?.name ?? companyName;
  }

  const subRole = (profile?.agent_profile as { subRole?: string } | null)
    ?.subRole;

  return {
    companyIds,
    agent: {
      name: cfg?.assistant_name ?? profile?.name ?? PLACEHOLDER_AGENT.name,
      role: subRole ?? PLACEHOLDER_AGENT.role,
      companyName,
    },
  };
}
