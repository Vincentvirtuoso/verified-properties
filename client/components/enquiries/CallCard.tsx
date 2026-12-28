import type { ThreadEvent } from "@/types";
import { cn, format } from "@/utils";
import { useState } from "react";
import {
  LuPhoneMissed,
  LuPhone,
  LuChevronDown,
  LuLoaderCircle,
  LuFileText,
} from "react-icons/lu";

type TranscriptMessage = {
  role: "user" | "assistant";
  text: string;
  at: string;
};

export function CallCard({
  event,
  enquiryId,
  canViewTranscript,
}: {
  event: Extract<ThreadEvent, { type: "call" }>;
  enquiryId: string;
  canViewTranscript: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [fullTranscriptOpen, setFullTranscriptOpen] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([]);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);

  const minutes = Math.floor(event.durationSeconds / 60);
  const seconds = event.durationSeconds % 60;
  const isMissed = event.outcome === "missed";

  async function loadFullTranscript() {
    if (transcript.length > 0) {
      setFullTranscriptOpen((value) => !value);
      return;
    }

    setFullTranscriptOpen(true);
    setTranscriptLoading(true);
    setTranscriptError(null);

    try {
      const response = await fetch(
        `/api/enquiries/${encodeURIComponent(enquiryId)}/call/transcript`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load transcript.");
      }

      setTranscript(result.transcript ?? []);
    } catch (error) {
      setTranscriptError(
        error instanceof Error ? error.message : "Unable to load transcript.",
      );
    } finally {
      setTranscriptLoading(false);
    }
  }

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

        {canViewTranscript && event.caller === "assistant" && (
          <div className="mt-3 border-t border-border pt-3">
            <button
              onClick={loadFullTranscript}
              disabled={transcriptLoading}
              className="flex items-center gap-2 text-xs font-medium text-primary transition-colors hover:opacity-80 disabled:opacity-50"
            >
              {transcriptLoading ? (
                <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LuFileText className="h-3.5 w-3.5" />
              )}

              {fullTranscriptOpen
                ? "Hide full transcript"
                : "View full transcript"}
            </button>

            {fullTranscriptOpen && (
              <div className="mt-3 space-y-3">
                {transcriptLoading && (
                  <p className="text-xs text-muted">Loading transcript...</p>
                )}

                {transcriptError && (
                  <p className="text-xs text-destructive">{transcriptError}</p>
                )}

                {!transcriptLoading &&
                  !transcriptError &&
                  transcript.length === 0 && (
                    <p className="text-xs text-muted">
                      No transcript is available for this call.
                    </p>
                  )}

                {transcript.map((message, index) => (
                  <div key={`${message.at}-${index}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-foreground">
                        {message.role === "assistant"
                          ? "AI Assistant"
                          : "Buyer"}
                      </span>

                      <span className="text-[10px] text-muted">
                        {format(new Date(message.at), "HH:mm")}
                      </span>
                    </div>

                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-muted">
                      {message.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
