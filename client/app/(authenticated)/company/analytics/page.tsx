"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { createClient } from "@affilhomes/shared/supabase/client";
import {
  DataTable,
  type DataTableColumn,
} from "@affilhomes/shared/ui/DataTable";
import { useListingDetails } from "@/lib/listing-details";
import { CompanyAnalyticsSkeleton } from "./CompanyAnalyticsSkeleton";
import { ListingCell } from "@/components/analytics/ListingCell";

type Range = 7 | 30 | 90;

type Totals = { views: number; enquiries: number; deals_closed: number };

type ListingRow = {
  listing_id: string;
  holder_id: string;
  views: number;
  enquiries: number;
  deals_closed: number;
};

type MemberRow = {
  user_id: string;
  views: number;
  enquiries: number;
  deals_closed: number;
};

type ResponseRow = {
  holder_id: string;
  enquiries: number;
  replied: number;
  median_minutes: number | null;
};

type MemberTableRow = MemberRow & {
  name: string;
  medianMinutes: number | null;
  replyRate: number | null;
  replied: number;
  enquiriesForReply: number;
};

function isoDay(daysAgo: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function pct(part: number, whole: number) {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}

function formatMinutes(m: number | null) {
  if (m == null) return "—";
  if (m < 60) return `${Math.round(m)} min`;
  if (m < 60 * 48) return `${(m / 60).toFixed(1)} hrs`;
  return `${Math.round(m / 1440)} days`;
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-foreground">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export default function CompanyAnalyticsPage() {
  const { user, companies } = useAuth();
  const supabase = useMemo(() => createClient(), []);

  const primaryId =
    typeof user?.companyId === "string" ? user.companyId : user?.companyId?._id;
  const company = companies.find((c) => c._id === primaryId) ?? companies[0];
  const companyId = company?._id;

  const [range, setRange] = useState<Range>(30);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [listings, setListings] = useState<ListingRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [responses, setResponses] = useState<ResponseRow[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const details = useListingDetails(listings.map((r) => r.listing_id));

  useEffect(() => {
    if (!companyId) return;
    let cancelled = false;

    setLoading(true);
    setError(null);

    const args = {
      p_company_id: companyId,
      p_from: isoDay(range),
      p_to: isoDay(0),
    };

    Promise.all([
      supabase.rpc("get_company_analytics", args),
      supabase.rpc("get_company_response_times", args),
    ]).then(async ([analytics, times]) => {
      if (cancelled) return;

      if (analytics.error) {
        const denied = analytics.error.message.includes("not allowed");
        setError(
          denied
            ? "You don't have access to company analytics. Ask a company owner to turn on view analytics for your account."
            : "Couldn't load analytics. Refresh the page to try again.",
        );
        console.error(analytics.error);
        setLoading(false);
        return;
      }

      const payload = analytics.data as {
        totals: Totals;
        per_listing: ListingRow[];
        per_member: MemberRow[];
      };

      setTotals(payload.totals);
      setListings(payload.per_listing ?? []);
      setMembers(payload.per_member ?? []);
      setResponses((times.data ?? []) as ResponseRow[]);

      const ids = (payload.per_member ?? []).map((m) => m.user_id);
      if (ids.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, name")
          .in("id", ids);
        if (!cancelled) {
          setNames(
            Object.fromEntries(
              (profiles ?? []).map((p) => [p.id, p.name ?? ""]),
            ),
          );
        }
      }

      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [companyId, range, supabase]);

  const memberRows = useMemo<MemberTableRow[]>(
    () =>
      members.map((m) => {
        const r = responses.find((x) => x.holder_id === m.user_id);
        return {
          ...m,
          name: names[m.user_id] || m.user_id.slice(0, 8),
          medianMinutes: r?.median_minutes ?? null,
          replied: Number(r?.replied ?? 0),
          enquiriesForReply: Number(r?.enquiries ?? 0),
          replyRate: r ? pct(Number(r.replied), Number(r.enquiries)) : null,
        };
      }),
    [members, responses, names],
  );

  const memberColumns = useMemo<DataTableColumn<MemberTableRow>[]>(
    () => [
      {
        id: "member",
        header: "Member",
        accessor: (r) => r.name,
        sortable: true,
        searchable: true,
        hideable: false,
      },
      {
        id: "views",
        header: "Views",
        accessor: (r) => Number(r.views),
        sortable: true,
        align: "right",
      },
      {
        id: "enquiries",
        header: "Enquiries",
        accessor: (r) => Number(r.enquiries),
        sortable: true,
        align: "right",
      },
      {
        id: "deals",
        header: "Deals",
        accessor: (r) => Number(r.deals_closed),
        sortable: true,
        align: "right",
      },
      {
        id: "conversion",
        header: "Conversion",
        accessor: (r) => pct(Number(r.deals_closed), Number(r.enquiries)),
        cell: (r) => {
          const v = pct(Number(r.deals_closed), Number(r.enquiries));
          return v == null ? "—" : `${v}%`;
        },
        sortable: true,
        align: "right",
      },
      {
        id: "reply",
        header: "Median reply",
        accessor: (r) => r.medianMinutes,
        cell: (r) => formatMinutes(r.medianMinutes),
        sortable: true,
        align: "right",
      },
    ],
    [],
  );

  const listingColumns = useMemo<DataTableColumn<ListingRow>[]>(
    () => [
      {
        id: "listing",
        header: "Listing",
        accessor: (r) => details[r.listing_id]?.title ?? "",
        cell: (r) => (
          <ListingCell
            detail={details[r.listing_id]}
            fallbackId={r.listing_id}
          />
        ),
        sortable: true,
        searchable: true,
        hideable: false,
      },
      {
        id: "lister",
        header: "Listed by",
        accessor: (r) => names[r.holder_id] ?? "",
        cell: (r) => names[r.holder_id] || r.holder_id.slice(0, 8),
        sortable: true,
        searchable: true,
      },
      {
        id: "views",
        header: "Views",
        accessor: (r) => Number(r.views),
        sortable: true,
        align: "right",
      },
      {
        id: "enquiries",
        header: "Enquiries",
        accessor: (r) => Number(r.enquiries),
        sortable: true,
        align: "right",
      },
      {
        id: "deals",
        header: "Deals",
        accessor: (r) => Number(r.deals_closed),
        sortable: true,
        align: "right",
      },
      {
        id: "conversion",
        header: "Conversion",
        accessor: (r) => pct(Number(r.deals_closed), Number(r.enquiries)),
        cell: (r) => {
          const v = pct(Number(r.deals_closed), Number(r.enquiries));
          return v == null ? "—" : `${v}%`;
        },
        sortable: true,
        align: "right",
      },
    ],
    [names, details],
  );

  if (!companyId) {
    return (
      <p className="p-6 text-sm text-muted">
        No company found for this account.
      </p>
    );
  }

  const replyRate = pct(
    responses.reduce((s, r) => s + Number(r.replied), 0),
    responses.reduce((s, r) => s + Number(r.enquiries), 0),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Analytics</h1>
          <p className="text-sm text-muted">{company?.name}</p>
        </div>
        <div className="inline-flex rounded-lg border border-border p-1">
          {([7, 30, 90] as Range[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-md px-3 py-1.5 text-sm transition-colors ${
                range === r
                  ? "bg-primary text-primary-foreground"
                  : "text-muted hover:bg-secondary"
              }`}
            >
              {r}d
            </button>
          ))}
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-border bg-card p-4 text-sm text-foreground"
        >
          {error}
        </p>
      )}

      {loading ? (
        <CompanyAnalyticsSkeleton />
      ) : (
        totals && (
          <>
            <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat
                label="Views"
                value={Number(totals.views).toLocaleString()}
              />
              <Stat
                label="Enquiries"
                value={Number(totals.enquiries).toLocaleString()}
              />
              <Stat
                label="Conversion"
                value={
                  pct(totals.deals_closed, totals.enquiries) == null
                    ? "—"
                    : `${pct(totals.deals_closed, totals.enquiries)}%`
                }
                hint={`${totals.deals_closed} deal${totals.deals_closed === 1 ? "" : "s"} closed`}
              />
              <Stat
                label="Enquiry reply rate"
                value={replyRate == null ? "—" : `${replyRate}%`}
              />
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">Team</h2>
              <DataTable<MemberTableRow>
                data={memberRows}
                columns={memberColumns}
                getRowId={(r) => r.user_id}
                searchable
                searchPlaceholder="Search members"
                emptyTitle="No member activity"
                emptyDescription="Member activity will appear here once listings get views or enquiries."
              />
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                Listings
              </h2>
              <DataTable<ListingRow>
                data={listings}
                columns={listingColumns}
                getRowId={(r) => r.listing_id}
                searchable
                searchPlaceholder="Search listings"
                emptyTitle="No listing activity"
                emptyDescription="Listing views and enquiries will appear here."
              />
            </section>
          </>
        )
      )}
    </div>
  );
}
