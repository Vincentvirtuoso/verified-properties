"use client";

import { useEffect, useMemo, useState } from "react";
import { RequireAgent } from "@/components/access/RouteGates";
import {
  DataTable,
  type DataTableColumn,
} from "@affilhomes/shared/ui/DataTable";
import { createClient } from "@affilhomes/shared/supabase/client";
import { useListingDetails } from "@/lib/listing-details";
import { ListingCell } from "@/components/analytics/ListingCell";

type Range = 7 | 30 | 90;

type ListingRow = {
  listing_id: string;
  views: number;
  enquiries: number;
  deals_closed: number;
};

type ResponseRow = {
  enquiries: number;
  replied: number;
  median_minutes: number | null;
  avg_minutes: number | null;
};

function isoDay(daysAgo: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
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

function AgentAnalyticsContent() {
  const [range, setRange] = useState<Range>(30);
  const [rows, setRows] = useState<ListingRow[]>([]);
  const [response, setResponse] = useState<ResponseRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const details = useListingDetails(rows.map((r) => r.listing_id));

  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const args = { p_from: isoDay(range), p_to: isoDay(0) };

    Promise.all([
      supabase.rpc("get_agent_analytics", args),
      supabase.rpc("get_agent_response_times", args),
    ]).then(([listings, times]) => {
      if (cancelled) return;
      if (listings.error || times.error) {
        setError("Couldn't load analytics. Refresh the page to try again.");
        console.error(listings.error ?? times.error);
      } else {
        setRows((listings.data ?? []) as ListingRow[]);
        setResponse((times.data?.[0] ?? null) as ResponseRow | null);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [range, supabase]);

  const totals = useMemo(() => {
    const views = rows.reduce((s, r) => s + Number(r.views), 0);
    const enquiries = rows.reduce((s, r) => s + Number(r.enquiries), 0);
    const deals = rows.reduce((s, r) => s + Number(r.deals_closed), 0);
    const conversion =
      enquiries > 0 ? Math.round((deals / enquiries) * 100) : null;
    return { views, enquiries, deals, conversion };
  }, [rows]);

  const columns = useMemo<DataTableColumn<ListingRow>[]>(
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
        id: "views",
        header: "Views",
        accessor: (r) => Number(r.views),
        cell: (r) => Number(r.views).toLocaleString(),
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
        accessor: (r) =>
          Number(r.enquiries) > 0
            ? Math.round((Number(r.deals_closed) / Number(r.enquiries)) * 100)
            : null,
        cell: (r) =>
          Number(r.enquiries) > 0
            ? `${Math.round((Number(r.deals_closed) / Number(r.enquiries)) * 100)}%`
            : "—",
        sortable: true,
        align: "right",
      },
    ],
    [details],
  );

  const replyRate =
    response && response.enquiries > 0
      ? Math.round((response.replied / response.enquiries) * 100)
      : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-foreground">Analytics</h1>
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
        <p role="status" className="text-sm text-muted">
          Loading analytics…
        </p>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Views" value={totals.views.toLocaleString()} />
            <Stat label="Enquiries" value={totals.enquiries.toLocaleString()} />
            <Stat
              label="Conversion"
              value={totals.conversion == null ? "—" : `${totals.conversion}%`}
              hint={`${totals.deals} deal${totals.deals === 1 ? "" : "s"} closed`}
            />
            <Stat
              label="Median reply"
              value={formatMinutes(response?.median_minutes ?? null)}
              hint={
                replyRate == null
                  ? undefined
                  : `${replyRate}% of enquiries replied to`
              }
            />
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">Listings</h2>
            <DataTable<ListingRow>
              data={rows}
              columns={columns}
              getRowId={(r) => r.listing_id}
              searchable
              searchPlaceholder="Search listings"
              initialHiddenColumns={[]}
              emptyTitle="No activity in this period"
              emptyDescription="Views and enquiries for your listings will appear here."
            />
          </section>
        </>
      )}
    </div>
  );
}

export default function AgentAnalyticsPage() {
  return (
    <RequireAgent>
      <AgentAnalyticsContent />
    </RequireAgent>
  );
}
