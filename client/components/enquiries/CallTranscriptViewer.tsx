"use client";

import { useEffect, useState } from "react";
import { LuFileText, LuX, LuLoaderCircle } from "react-icons/lu";

type TranscriptTurn = {
  role: "user" | "assistant";
  text: string;
  at: string;
};

type TranscriptResponse = {
  callId: string;
  transcript: TranscriptTurn[];
  createdAt: string | null;
};

export function CallTranscriptViewer({ enquiryId }: { enquiryId: string }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<TranscriptResponse | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(
          `/api/enquiries/${enquiryId}/call/transcript`,
          { cache: "no-store" },
        );

        if (!response.ok) {
          if (response.status === 403) {
            throw new Error(
              "You don't have permission to view this transcript.",
            );
          }
          throw new Error("Couldn't load the call transcript.");
        }

        const result = (await response.json()) as TranscriptResponse;

        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Couldn't load the call transcript.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [open, enquiryId]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted/30"
      >
        <LuFileText className="h-3.5 w-3.5" />
        View transcript
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="transcript-title"
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl"
          >
            <header className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 id="transcript-title" className="font-semibold">
                  AI call transcript
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Full conversation between the buyer and AI assistant.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close transcript"
                className="rounded-lg p-2 text-muted hover:bg-muted/30"
              >
                <LuX className="h-5 w-5" />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted">
                  <LuLoaderCircle className="h-4 w-4 animate-spin" />
                  Loading transcript…
                </div>
              ) : error ? (
                <p
                  role="alert"
                  className="py-10 text-center text-sm text-danger"
                >
                  {error}
                </p>
              ) : !data?.transcript.length ? (
                <p className="py-10 text-center text-sm text-muted">
                  No transcript is available for this call yet.
                </p>
              ) : (
                data.transcript.map((turn, index) => (
                  <article
                    key={`${index}-${turn.at}`}
                    className={`max-w-[90%] rounded-xl p-3.5 ${
                      turn.role === "assistant"
                        ? "bg-muted/30"
                        : "ml-auto bg-primary/10"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-4">
                      <span className="text-xs font-semibold text-foreground">
                        {turn.role === "assistant" ? "AI assistant" : "Buyer"}
                      </span>

                      <time className="text-[10px] text-muted">
                        {new Date(turn.at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </div>

                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                      {turn.text}
                    </p>
                  </article>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
