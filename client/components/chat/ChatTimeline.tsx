"use client";

import { Fragment, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export interface ChatTimelineMessage {
  id: string;
  text: string;
  senderName: string;
  isMine: boolean;
  sentAt: string;
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function dayLabel(date: Date) {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(date, today)) return "Today";
  if (sameDay(date, yesterday)) return "Yesterday";
  return date.toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export function ChatTimeline<T extends ChatTimelineMessage>({
  messages,
  emptyText = "No messages yet.",
  className,
}: {
  messages: T[];
  emptyText?: string;
  className?: string;
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  if (messages.length === 0) {
    return <p className="py-16 text-center text-sm text-muted">{emptyText}</p>;
  }

  return (
    <div
      role="log"
      aria-live="polite"
      aria-label="Conversation messages"
      className={className}
    >
      {messages.map((m, i) => {
        const date = new Date(m.sentAt);
        const prev = i > 0 ? messages[i - 1] : undefined;
        const newDay = !prev || !sameDay(date, new Date(prev.sentAt));
        const newSender =
          newDay ||
          !prev ||
          prev.senderName !== m.senderName ||
          prev.isMine !== m.isMine;

        return (
          <Fragment key={m.id}>
            {newDay && (
              <div className="my-6 flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="text-[11px] font-medium text-muted">
                  {dayLabel(date)}
                </span>
                <div className="h-px flex-1 bg-border" />
              </div>
            )}

            <div
              className={cn(
                "flex",
                m.isMine ? "justify-end" : "justify-start",
                newSender ? "mt-4" : "mt-1",
              )}
            >
              <div className="max-w-[80%] sm:max-w-[65%]">
                {!m.isMine && newSender && (
                  <p className="mb-1 px-1 text-xs font-medium text-muted">
                    {m.senderName}
                  </p>
                )}
                <div
                  className={cn(
                    "whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                    m.isMine
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : "rounded-bl-md border border-border bg-card text-foreground",
                  )}
                >
                  {m.text}
                </div>
                <p
                  className={cn(
                    "mt-1 px-1 text-[11px] text-muted",
                    m.isMine && "text-right",
                  )}
                >
                  {date.toLocaleTimeString("en-NG", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            </div>
          </Fragment>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
