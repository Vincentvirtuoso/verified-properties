"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LuLock, LuMessageSquare } from "react-icons/lu";
import { Badge, Button } from "@affilhomes/shared/ui";
import { Alert } from "@affilhomes/shared/ui/Alert";
import { Skeleton } from "@affilhomes/shared/ui/Skeleton";
import { useAuth } from "@/contexts/AuthContext";
import {
  formatJvDate,
  listMyJvThreads,
  toJvViewer,
  type JvThreadSummary,
} from "@/lib/jv-api";

const READ_ONLY_LABEL: Record<
  NonNullable<JvThreadSummary["readOnlyReason"]>,
  string
> = {
  request_closed: "Read-only: request closed",
  inactive: "Read-only: inactive for 90 days",
};

function ThreadListSkeleton() {
  return (
    <main
      className="mx-auto max-w-3xl px-4 py-12"
      aria-busy="true"
      aria-label="Loading conversations"
    >
      <header className="mb-8 space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </header>
      <ul className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <li
            key={i}
            className="flex gap-4 rounded-xl border border-border bg-card p-5"
          >
            <Skeleton className="h-5 w-5 shrink-0 rounded" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-4 w-full" />
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function MyJvThreadsPage() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const viewer = useMemo(() => (user ? toJvViewer(user) : null), [user]);
  const [threads, setThreads] = useState<JvThreadSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!viewer) return;
    let cancelled = false;
    setError(null);

    listMyJvThreads(viewer)
      .then((rows) => {
        if (!cancelled) setThreads(rows);
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Couldn't load your conversations. Please refresh the page.",
          );
      });

    return () => {
      cancelled = true;
    };
  }, [viewer]);

  if (isLoading) return <ThreadListSkeleton />;

  if (!isAuthenticated || !viewer) {
    return (
      <main className="py-24 text-center">
        <LuLock className="mx-auto mb-4 h-10 w-10 text-primary" />
        <p className="mb-6 text-subtle">
          Sign in to see your JV conversations.
        </p>
        <Button asChild>
          <Link href="/login">Sign in</Link>
        </Button>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <Alert variant="destructive">{error}</Alert>
      </main>
    );
  }

  if (!threads) return <ThreadListSkeleton />;

  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">My JV Threads</h1>
        <p className="mt-2 text-subtle">
          Conversations from accepted requests. These stay available even if
          your subscription has lapsed.
        </p>
      </header>

      {threads.length === 0 && (
        <p className="py-16 text-center text-subtle">
          No accepted conversations yet.
        </p>
      )}

      <ul className="space-y-3">
        {threads.map((t) => (
          <li key={t.id}>
            <Link
              href={`/jv-opportunity/threads/${t.id}`}
              className="flex gap-4 rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/50"
            >
              <LuMessageSquare className="mt-1 h-5 w-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="truncate font-semibold text-foreground">
                    {t.requestTitle}
                  </h2>
                  <span className="text-xs text-muted">
                    {formatJvDate(t.lastActivityAt)}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-muted">{t.counterpartName}</p>
                <p className="mt-2 truncate text-sm text-subtle">
                  {t.lastMessagePreview}
                </p>
                {t.readOnly && t.readOnlyReason && (
                  <Badge variant="secondary" className="mt-3">
                    {READ_ONLY_LABEL[t.readOnlyReason]}
                  </Badge>
                )}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
