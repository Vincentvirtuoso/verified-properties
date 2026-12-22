"use client";

import { Skeleton } from "@affilhomes/shared/ui/Skeleton";

function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="rounded-xl border border-border bg-card">
      {/* Toolbar: search + column toggle */}
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Skeleton className="h-9 w-72 max-w-[50%]" />
        <div className="ml-auto flex items-center gap-2">
          <Skeleton className="h-9 w-9 rounded-lg" />
        </div>
      </div>

      {/* Column headers */}
      <div className="flex items-center gap-4 border-b border-border px-4 py-3">
        <Skeleton className="h-3 flex-2" />
        <Skeleton className="h-3 flex-1" />
        <Skeleton className="h-3 flex-1" />
        <Skeleton className="h-3 flex-1" />
        <Skeleton className="h-3 flex-1" />
        <Skeleton className="h-3 flex-1" />
      </div>

      {/* Rows */}
      <div className="divide-y divide-border">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 px-4 py-4">
            <Skeleton className="h-4 flex-2" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 flex-1" />
          </div>
        ))}
      </div>
    </div>
  );
}

function StatSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <Skeleton className="h-3 w-16" />
      <Skeleton className="mt-3 h-7 w-24" />
      <Skeleton className="mt-2 h-3 w-28" />
    </div>
  );
}

export function CompanyAnalyticsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header: title + subtitle + range toggle */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="inline-flex rounded-lg border border-border p-1">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="mx-0.5 h-8 w-10 rounded-md" />
          ))}
        </div>
      </header>

      {/* Stat cards */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <StatSkeleton key={i} />
        ))}
      </section>

      {/* Team table */}
      <section className="space-y-3">
        <Skeleton className="h-4 w-16" />
        <TableSkeleton rows={5} />
      </section>

      {/* Listings table */}
      <section className="space-y-3">
        <Skeleton className="h-4 w-20" />
        <TableSkeleton rows={6} />
      </section>
    </div>
  );
}
