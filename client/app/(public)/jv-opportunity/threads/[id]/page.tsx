"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { LuArrowLeft, LuLock, LuMail, LuPhone } from "react-icons/lu";
import { Badge, Button } from "@affilhomes/shared/ui";
import { Alert } from "@affilhomes/shared/ui/Alert";
import { Skeleton } from "@affilhomes/shared/ui/Skeleton";
import { useAuth } from "@/contexts/AuthContext";
import {
  JvApiError,
  getJvThread,
  sendJvMessage,
  subscribeToJvThread,
  toJvViewer,
  type JvThreadDetail,
} from "@/lib/jv-api";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { ChatTimeline } from "@/components/chat/ChatTimeline";

const READ_ONLY_TEXT: Record<
  NonNullable<JvThreadDetail["readOnlyReason"]>,
  string
> = {
  request_closed:
    "This request has been closed, so the conversation is read-only.",
  inactive:
    "No messages for 90 days, so the conversation is read-only. It reopens only if the request is still open.",
};

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function ThreadSkeleton() {
  return (
    <main
      className="mx-auto max-w-3xl px-4 py-8"
      aria-busy="true"
      aria-label="Loading conversation"
    >
      <Skeleton className="mb-6 h-14 w-full rounded-xl" />
      <div className="space-y-4">
        <Skeleton className="h-12 w-2/5 rounded-2xl" />
        <Skeleton className="ml-auto h-12 w-1/3 rounded-2xl" />
        <Skeleton className="h-16 w-1/2 rounded-2xl" />
      </div>
    </main>
  );
}

export default function JvThreadPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isAuthenticated, isLoading } = useAuth();
  const viewer = useMemo(() => (user ? toJvViewer(user) : null), [user]);

  const [thread, setThread] = useState<JvThreadDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!viewer) return;
    try {
      setThread(await getJvThread(viewer, id));
      setError(null);
    } catch (err) {
      setError(
        err instanceof JvApiError
          ? err.message
          : "Could not load this conversation.",
      );
    }
  }, [viewer, id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Live updates, with a polling fallback in case the subscription drops.
  useEffect(() => {
    if (!id) return;
    const unsubscribe = subscribeToJvThread(id, () => void load());
    const timer = window.setInterval(() => void load(), 15_000);
    return () => {
      unsubscribe?.();
      window.clearInterval(timer);
    };
  }, [id, load]);

  const handleSend = async (text: string): Promise<boolean> => {
    const body = text.trim();
    if (!viewer || !body || thread?.readOnly) return false;
    setError(null);
    try {
      await sendJvMessage(viewer, id, body);
      await load();
      return true;
    } catch (err) {
      setError(
        err instanceof JvApiError
          ? err.message
          : "Message not sent. Try again.",
      );
      return false;
    }
  };

  if (isLoading) return <ThreadSkeleton />;

  if (!isAuthenticated || !viewer) {
    return (
      <main className="py-24 text-center">
        <LuLock className="mx-auto mb-4 h-10 w-10 text-primary" />
        <p className="mb-6 text-subtle">Sign in to view this conversation.</p>
        <Button asChild>
          <a href="/login">Sign in</a>
        </Button>
      </main>
    );
  }

  if (!thread) {
    return error ? (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <Alert variant="destructive">{error}</Alert>
      </main>
    ) : (
      <ThreadSkeleton />
    );
  }

  const { counterpart } = thread;

  return (
    <div className="flex min-h-[80vh] flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          <Button
            variant="ghost"
            size="icon"
            href="/jv-opportunity/threads"
            aria-label="All threads"
          >
            <LuArrowLeft className="h-4 w-4" />
          </Button>

          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary"
          >
            {initials(counterpart.name)}
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {counterpart.name}
            </p>
            <p className="truncate text-xs text-muted">{thread.requestTitle}</p>
          </div>

          {thread.readOnly && <Badge variant="secondary">Read-only</Badge>}
        </div>

        <div className="mx-auto flex max-w-3xl flex-wrap gap-x-4 gap-y-1 px-4 pb-3 text-xs text-muted">
          <a
            href={`tel:${counterpart.phone}`}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <LuPhone className="h-3.5 w-3.5" />
            {counterpart.phone}
          </a>
          <a
            href={`mailto:${counterpart.email}`}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
          >
            <LuMail className="h-3.5 w-3.5" />
            {counterpart.email}
          </a>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        {thread.readOnly && thread.readOnlyReason && (
          <div className="mb-6 flex items-start gap-2 rounded-xl border border-border bg-inverse px-4 py-3 text-sm text-muted">
            <LuLock className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{READ_ONLY_TEXT[thread.readOnlyReason]}</p>
          </div>
        )}

        <ChatTimeline
          messages={thread.messages}
          emptyText="No messages yet. Say hello to start."
          className="pb-2"
        />
      </main>

      <footer className="sticky">
        <div className="mx-auto max-w-3xl">
          <ChatComposer
            onSend={handleSend}
            disabled={thread.readOnly}
            error={error}
          />
        </div>
      </footer>
    </div>
  );
}
