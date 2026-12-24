"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { IconType } from "react-icons";
import {
  LuArrowLeft,
  LuChevronDown,
  LuEllipsis,
  LuFlag,
  LuPhone,
  LuPhoneMissed,
  LuScale,
  LuSend,
  LuShieldAlert,
  LuTriangleAlert,
  LuTrash2,
} from "react-icons/lu";

import type { Enquiry, ThreadEvent } from "@affilhomes/shared/types/enquiry";
import { format } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { createClient } from "@affilhomes/shared/supabase/client";
import {
  callRowToEvent,
  EnquiryCallRow,
  fetchEnquiryCall,
  fetchEnquiryMessages,
  fetchTeamEnquiryMessages,
  markEnquiryRead,
  sendEnquiryMessage,
  updateEnquiryStage,
  type EnquiryStage,
} from "@affilhomes/shared/supabase";
import Select from "@affilhomes/shared/ui/Select";
import { Skeleton } from "@affilhomes/shared/ui/Skeleton";
import { AiCallCard } from "./AiCallCard";
import { ConsultantModal } from "./ConsultantModal";

const STAGES: EnquiryStage[] = ["qualification", "selection", "inspection"];
const MAX_MESSAGE_LENGTH = 2000;
const MARKETING_SITE_URL = process.env.NEXT_PUBLIC_MARKETING_SITE_URL ?? "";

interface EnquiryThreadProps {
  enquiry: Enquiry;
  isAgentSide: boolean;
  onBack: () => void;
  onChanged?: () => void;
  readOnly?: boolean;
  isTeammate?: boolean;
  onReportChat?: () => void;
  onFlagCallSummary?: () => void;
  onDeleteCallSummary?: () => void;
}

type EventGroup = {
  key: string;
  label: string;
  events: ThreadEvent[];
};

function isSameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getDateGroupLabel(date: Date) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (isSameDay(date, today)) return "Today";
  if (isSameDay(date, yesterday)) return "Yesterday";

  return format(date, "EEE, do MMMM yyyy");
}

function groupEvents(events: ThreadEvent[]): EventGroup[] {
  const sorted = [...events].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );

  const groups = sorted.reduce<Map<string, EventGroup>>((groups, event) => {
    const date = new Date(event.timestamp);
    if (Number.isNaN(date.getTime())) return groups;

    const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    const existing = groups.get(key);

    if (existing) {
      existing.events.push(event);
    } else {
      groups.set(key, { key, label: getDateGroupLabel(date), events: [event] });
    }

    return groups;
  }, new Map());

  return Array.from(groups.values());
}

function MessageSkeleton({
  mine = false,
  width,
}: {
  mine?: boolean;
  width: string;
}) {
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div className="max-w-[78%] sm:max-w-[65%]" style={{ width }}>
        <Skeleton
          className={cn(
            "h-14 rounded-2xl",
            mine ? "rounded-br-xs" : "rounded-bl-xs",
          )}
        />
      </div>
    </div>
  );
}

function MessageListSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading messages">
      <section>
        <div className="mb-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-border" />
          <Skeleton className="h-5 w-16 rounded-full" />
          <div className="h-px flex-1 bg-border" />
        </div>
        <div className="space-y-3">
          <MessageSkeleton mine={false} width="58%" />
          <MessageSkeleton mine={true} width="42%" />
          <MessageSkeleton mine={false} width="66%" />
          <MessageSkeleton mine={true} width="38%" />
          <MessageSkeleton mine={false} width="52%" />
          <MessageSkeleton mine={true} width="45%" />
        </div>
      </section>
    </div>
  );
}

export function EnquiryThread({
  enquiry,
  isAgentSide,
  isTeammate = false,
  onBack,
  onChanged,
  readOnly = false,
  onReportChat,
  onFlagCallSummary,
  onDeleteCallSummary,
}: EnquiryThreadProps) {
  const { user } = useAuth();
  const userId = user?._id;
  const [events, setEvents] = useState<ThreadEvent[]>(enquiry.events);
  const [loading, setLoading] = useState(true);
  const [consultantOpen, setConsultantOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [realtimeOnline, setRealtimeOnline] = useState<boolean | null>(null);
  const [stage, setStage] = useState<EnquiryStage>(enquiry.stage);
  const [callRow, setCallRow] = useState<EnquiryCallRow | null>(null);

  const scrollAnchorRef = useRef<HTMLDivElement>(null);
  const lastCountRef = useRef(0);

  const isClosed =
    enquiry.status === "cancelled" || enquiry.status === "deal_closed";

  useEffect(() => {
    setStage(enquiry.stage);
  }, [enquiry.stage]);

  const loadCall = useCallback(
    () =>
      fetchEnquiryCall(enquiry.id)
        .then(setCallRow)
        .catch(() => {}),
    [enquiry.id],
  );
  const loadThread = useCallback(
    () =>
      isTeammate
        ? fetchTeamEnquiryMessages(enquiry.id)
        : fetchEnquiryMessages(enquiry.id),
    [enquiry.id, isTeammate],
  );

  useEffect(() => {
    let cancelled = false;
    let realtimeReady = false;
    let loadVersion = 0;
    const refreshThread = async () => {
      const version = ++loadVersion;
      try {
        const rows = await loadThread();
        if (cancelled || version !== loadVersion) return;
        setEvents(rows);

        if (userId && rows.length > lastCountRef.current) {
          void markEnquiryRead(enquiry.id).catch(() => {});
        }
        lastCountRef.current = rows.length;

        setError(null);
        void loadCall();
        if (userId) void markEnquiryRead(enquiry.id).catch(() => {});
      } catch {
        if (!cancelled && version === loadVersion)
          setError("Couldn't load this conversation.");
      } finally {
        if (!cancelled && version === loadVersion) setLoading(false);
      }
    };

    void refreshThread();
    const supabase = createClient();
    const channel = isTeammate
      ? enquiry.companyId
        ? supabase
            .channel(`company-enquiries:${enquiry.companyId}`, {
              config: { private: true },
            })
            .on("broadcast", { event: "message_insert" }, ({ payload }) => {
              const row = payload as { inquiry_id?: string };
              if (row.inquiry_id === enquiry.id) void refreshThread();
            })
        : null
      : supabase.channel(`enquiry-${enquiry.id}`).on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "inquiry_messages",
            filter: `inquiry_id=eq.${enquiry.id}`,
          },
          () => void refreshThread(),
        );

    const timer = window.setInterval(() => {
      if (!realtimeReady) void refreshThread();
    }, 10_000);

    if (channel) {
      channel.subscribe((status) => {
        realtimeReady = status === "SUBSCRIBED";
        setRealtimeOnline(realtimeReady);
        if (realtimeReady) void refreshThread();
      });
    }

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [loadThread,loadCall, isTeammate, enquiry.companyId, enquiry.id, userId]);

  useEffect(() => {
    void loadCall();
  }, [loadCall]);

  useEffect(() => {
    scrollAnchorRef.current?.scrollIntoView({ block: "end" });
  }, [events]);

  const callEvent = useMemo(() => callRowToEvent(callRow), [callRow]);
  const groupedEvents = useMemo(
    () => groupEvents(callEvent ? [...events, callEvent] : events),
    [events, callEvent],
  );

  const handleSend = async (text: string): Promise<boolean> => {
    if (!text || !user || sending) return false;

    if (text.length > MAX_MESSAGE_LENGTH) {
      setError(`Messages can be up to ${MAX_MESSAGE_LENGTH} characters.`);
      return false;
    }

    setSending(true);
    setError(null);

    try {
      const saved = await sendEnquiryMessage(enquiry.id, user._id, text);
      setEvents((prev) =>
        prev.some((ev) => ev.id === saved.id) ? prev : [...prev, saved],
      );
      onChanged?.();
      return true;
    } catch {
      setError("Message not sent. Please try again.");
      return false;
    } finally {
      setSending(false);
    }
  };

  const handleStage = async (next: EnquiryStage) => {
    const prev = stage;
    setStage(next);
    try {
      await updateEnquiryStage(enquiry.id, next);
      onChanged?.();
    } catch {
      setStage(prev);
      setError("Couldn't update the stage.");
    }
  };

  const closedLabel = enquiry.status?.replaceAll("_", " ");
  const showSkeleton = loading && events.length === 0;
  const realtimeUnavailable =
    realtimeOnline === false ||
    (isTeammate && !enquiry.companyId && realtimeOnline === null);

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="shrink-0 border-b border-border bg-card/95 px-4 py-3.5 backdrop-blur">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-muted/30 hover:text-foreground md:hidden"
            aria-label="Back to enquiries"
          >
            <LuArrowLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {isAgentSide ? enquiry.buyerName : enquiry.agentName}
            </p>

            <p className="mt-0.5 flex min-w-0 items-center text-xs text-muted">
              <span className="min-w-0 truncate">{enquiry.propertyTitle}</span>
              {isAgentSide && enquiry.buyerPhone && (
                <span className="shrink-0 whitespace-nowrap">
                  {" · "}
                  <a
                    href={`tel:${enquiry.buyerPhone}`}
                    className="text-primary hover:underline"
                  >
                    {enquiry.buyerPhone}
                  </a>
                </span>
              )}
            </p>
          </div>

          {isAgentSide && !isClosed && !readOnly ? (
            <Select
              options={STAGES.map((stage) => ({ value: stage, label: stage }))}
              value={stage}
              onChange={(value) => handleStage(value as EnquiryStage)}
              aria-label="Enquiry stage"
              className="min-w-25 shrink-0 rounded-full border-0 px-2.5 py-1 text-[11px] font-medium capitalize text-primary"
            />
          ) : (
            <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium capitalize text-primary">
              {isClosed ? closedLabel : stage}
            </span>
          )}

          <ThreadMenu
            hasCallSummary={!!callRow}
            onGetConsultant={
              !isAgentSide && !isTeammate && !readOnly && !isClosed
                ? () => setConsultantOpen(true)
                : undefined
            }
            propertyTitle={enquiry.propertyTitle}
            onReportChat={onReportChat}
            onFlagCallSummary={onFlagCallSummary}
            onDeleteCallSummary={onDeleteCallSummary}
          />
        </div>
      </header>

      {realtimeUnavailable && (
        <p
          role="status"
          className="border-b border-border bg-muted/20 px-4 py-2 text-center text-xs text-muted"
        >
          Live updates are reconnecting. Checking for new messages every 10
          seconds.
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="flex items-start gap-2 rounded-xl border border-warning/20 bg-warning/10 px-3.5 py-2.5">
            <LuShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <p className="text-xs leading-relaxed text-warning">
              For your safety, only make payments through Affilhomes. Never send
              money directly to an agent or buyer outside the platform.
            </p>
          </div>

          {showSkeleton ? (
            <MessageListSkeleton />
          ) : (
            <>
              {groupedEvents.map((group) => (
                <section key={group.key}>
                  <div className="mb-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-border" />
                    <span className="shrink-0 rounded-full border border-border bg-card px-3 py-1 text-[10px] font-medium text-muted shadow-sm">
                      {group.label}
                    </span>
                    <div className="h-px flex-1 bg-border" />
                  </div>

                  <div className="space-y-3">
                    {group.events.map((event) =>
                      event.type === "message" ? (
                        <MessageBubble
                          key={event.id}
                          event={event}
                          isAgentSide={isAgentSide}
                        />
                      ) : (
                        <CallCard key={event.id} event={event} />
                      ),
                    )}
                  </div>
                </section>
              ))}

              <div ref={scrollAnchorRef} />
            </>
          )}
        </div>
      </div>
      {!isAgentSide && !isTeammate && !readOnly && !isClosed && (
        <AiCallCard enquiryId={enquiry.id} onChanged={loadCall} />
      )}
      {isClosed || readOnly ? (
        <div className="shrink-0 border-t border-border bg-card px-4 py-3">
          <p className="text-center text-xs text-muted">
            {isClosed
              ? "This enquiry is closed."
              : `Only ${enquiry.agentName} can reply to this conversation.`}
          </p>
        </div>
      ) : (
        <ChatComposer
          onSend={handleSend}
          disabled={sending || showSkeleton}
          error={error}
        />
      )}
      <ConsultantModal
        open={consultantOpen}
        enquiryId={enquiry.id}
        onClose={() => setConsultantOpen(false)}
      />
    </div>
  );
}

function MessageBubble({
  event,
  isAgentSide,
}: {
  event: Extract<ThreadEvent, { type: "message" }>;
  isAgentSide: boolean;
}) {
  const isMine = isAgentSide
    ? event.sender === "agent"
    : event.sender === "buyer";

  return (
    <div className={cn("flex", isMine ? "justify-end" : "justify-start")}>
      <div className="max-w-[78%] sm:max-w-[65%]">
        <div
          className={cn(
            "px-4 py-3 text-sm leading-relaxed shadow-sm",
            isMine
              ? "rounded-2xl rounded-br-xs bg-primary text-primary-foreground"
              : "rounded-2xl rounded-bl-xs border border-border bg-card text-foreground",
          )}
        >
          <p className="whitespace-pre-wrap">{event.text}</p>

          <div
            className={cn(
              "mt-1.5 flex items-center gap-1 text-[10px]",
              isMine ? "justify-end text-primary-foreground/65" : "text-muted",
            )}
          >
            {event.sender === "assistant" && <span>Assistant ·</span>}
            <span>{format(event.timestamp, "HH:mm")}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function CallCard({
  event,
}: {
  event: Extract<ThreadEvent, { type: "call" }>;
}) {
  const [expanded, setExpanded] = useState(false);

  const minutes = Math.floor(event.durationSeconds / 60);
  const seconds = event.durationSeconds % 60;
  const isMissed = event.outcome === "missed";

  return (
    <div className="flex justify-center py-1">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
              isMissed
                ? "bg-destructive/10 text-destructive"
                : "bg-primary/10 text-primary",
            )}
          >
            {isMissed ? (
              <LuPhoneMissed className="h-4 w-4" />
            ) : (
              <LuPhone className="h-4 w-4" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-foreground">
              {event.caller === "assistant" ? "Assistant call" : "Agent call"}
              {isMissed && (
                <span className="font-medium text-destructive">
                  {" · Missed"}
                </span>
              )}
            </p>

            <p className="mt-0.5 text-[11px] text-muted">
              {format(event.timestamp, "EEE, do MMMM yyyy · HH:mm")}
              {event.outcome === "answered" &&
                ` · ${minutes}:${String(seconds).padStart(2, "0")}`}
            </p>
          </div>

          {event.transcript && (
            <button
              onClick={() => setExpanded((value) => !value)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-muted hover:text-foreground"
              aria-label={expanded ? "Hide transcript" : "Show transcript"}
              aria-expanded={expanded}
            >
              <LuChevronDown
                className={cn(
                  "h-4 w-4 transition-transform",
                  expanded && "rotate-180",
                )}
              />
            </button>
          )}
        </div>

        {event.summary && (
          <p className="mt-3 text-xs leading-relaxed text-muted">
            {event.summary}
          </p>
        )}

        {expanded && event.transcript && (
          <div className="mt-3 border-t border-border pt-3">
            <p className="whitespace-pre-line text-[11px] leading-relaxed text-muted">
              {event.transcript}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

interface ChatComposerProps {
  /** Returns `false` (or a rejected promise) if the send failed. */
  onSend: (text: string) => Promise<boolean> | boolean;
  placeholder?: string;
  disabled?: boolean;
  minRows?: number;
  maxRows?: number;
  className?: string;
  error?: string | null;
}

const LINE_HEIGHT = 20;
const VERTICAL_PADDING = 20;

function ChatComposer({
  onSend,
  placeholder = "Type a message...",
  disabled = false,
  minRows = 1,
  maxRows = 5,
  className,
  error,
}: ChatComposerProps) {
  const [draft, setDraft] = useState("");
  const [isOverflowing, setIsOverflowing] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const minHeight = LINE_HEIGHT * minRows + VERTICAL_PADDING;
  const maxHeight = LINE_HEIGHT * maxRows + VERTICAL_PADDING;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;

    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${next}px`;
    setIsOverflowing(el.scrollHeight > maxHeight);
  }, [draft, maxHeight]);

  const resetHeight = () => {
    const el = textareaRef.current;
    if (el) el.style.height = `${minHeight}px`;
  };

  const submit = async () => {
    const text = draft.trim();
    if (!text || disabled) return;

    const ok = await onSend(text);
    if (ok === false) return;

    setDraft("");
    resetHeight();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void submit();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  };

  return (
    <div
      className={cn(
        "shrink-0 border-t border-border bg-card px-4 py-3",
        className,
      )}
    >
      {error && (
        <p role="alert" className="mb-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          rows={minRows}
          maxLength={MAX_MESSAGE_LENGTH}
          style={{ minHeight, maxHeight }}
          className={cn(
            "flex-1 resize-none rounded-2xl border border-border",
            isOverflowing ? "overflow-y-auto" : "overflow-hidden",
            "bg-background px-4 py-2.5 text-sm leading-5 text-foreground",
            "placeholder:text-muted",
            "focus:outline-none focus:ring-2 focus:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        />

        <button
          type="submit"
          disabled={!draft.trim() || disabled}
          aria-label="Send message"
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
            "bg-primary text-primary-foreground transition-opacity",
            "disabled:opacity-40",
          )}
        >
          <LuSend className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}

type MenuItem = {
  label: string;
  icon: IconType;
  href?: string;
  onSelect?: () => void;
  danger?: boolean;
};

interface ThreadMenuProps {
  propertyTitle: string;
  hasCallSummary: boolean;
  onGetConsultant?: () => void;
  onReportChat?: () => void;
  onFlagCallSummary?: () => void;
  onDeleteCallSummary?: () => void;
}

function ThreadMenu({
  propertyTitle,
  hasCallSummary,
  onReportChat,
  onGetConsultant,
  onFlagCallSummary,
  onDeleteCallSummary,
}: ThreadMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const items: MenuItem[] = [
    ...(onGetConsultant
      ? [
          {
            label: "Get a legal consultant",
            icon: LuScale,
            onSelect: onGetConsultant,
          },
        ]
      : []),
    ...(hasCallSummary && onFlagCallSummary
      ? [
          {
            label: "Something's wrong",
            icon: LuTriangleAlert,
            onSelect: onFlagCallSummary,
          },
        ]
      : []),
    ...(onReportChat
      ? [
          {
            label: "Report this chat",
            icon: LuFlag,
            onSelect: onReportChat,
            danger: true,
          },
        ]
      : []),
    ...(hasCallSummary && onDeleteCallSummary
      ? [
          {
            label: "Delete call summary",
            icon: LuTrash2,
            onSelect: onDeleteCallSummary,
            danger: true,
          },
        ]
      : []),
  ];

  const itemClass =
    "flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-muted/30";

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Conversation options"
        className="flex h-9 w-9 items-center justify-center rounded-full text-muted transition-colors hover:bg-muted/30 hover:text-foreground"
      >
        <LuEllipsis className="h-5 w-5" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 mt-1 w-56 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg"
        >
          {items.map((item) => {
            const Icon = item.icon;
            const className = cn(
              itemClass,
              item.danger ? "text-destructive" : "text-foreground",
            );

            return item.href ? (
              <a
                key={item.label}
                role="menuitem"
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className={className}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </a>
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  item.onSelect?.();
                }}
                className={className}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
