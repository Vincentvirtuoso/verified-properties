"use client";

import { useEffect, useRef, useState } from "react";
import { LuAudioLines, LuPause, LuPlay, LuVolume2 } from "react-icons/lu";

export interface AssistantPreviewProps {
  assistantName: string;
  text: string;
  showAudio: boolean;
  requiredPlanLabel?: string;
}

export function AssistantPreview({
  assistantName,
  text,
  showAudio,
  requiredPlanLabel,
}: AssistantPreviewProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  const src = `/ai-previews/${encodeURIComponent(assistantName)}.wav`;

  useEffect(() => {
    if (!showAudio) return;

    const audio = new Audio(src);

    audio.onended = () => setPlaying(false);
    audio.onerror = () => {
      setFailed(true);
      setPlaying(false);
    };

    audioRef.current = audio;
    setFailed(false);

    return () => {
      audio.pause();
      audio.currentTime = 0;
      audioRef.current = null;
      setPlaying(false);
    };
  }, [src, showAudio]);

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio || failed) return;

    if (playing) {
      audio.pause();
      audio.currentTime = 0;
      setPlaying(false);
      return;
    }

    try {
      await audio.play();
      setPlaying(true);
    } catch {
      setFailed(true);
      setPlaying(false);
    }
  };

  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-card/40">
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <LuAudioLines className="h-4 w-4" />
          </div>

          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground">
              Voice preview
            </p>
            <p className="text-[11px] text-muted">What the buyer will hear</p>
          </div>
        </div>

        {showAudio && (
          <button
            type="button"
            onClick={toggle}
            disabled={failed}
            aria-label={
              failed
                ? "Preview unavailable"
                : playing
                  ? "Stop preview"
                  : `Play ${assistantName} voice preview`
            }
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {playing ? (
              <LuPause className="h-3.5 w-3.5" />
            ) : (
              <LuPlay className="h-3.5 w-3.5" />
            )}
            {failed ? "Unavailable" : playing ? "Stop" : "Listen"}
          </button>
        )}
      </div>

      <div className="px-4 py-4">
        <div className="flex gap-3">
          <LuVolume2 className="mt-0.5 h-4 w-4 shrink-0 text-muted" />

          <p className="text-sm leading-6 text-foreground">“{text}”</p>
        </div>

        {showAudio && (
          <div className="mt-3 flex items-center gap-2 pl-7">
            <span className="text-[11px] text-muted">
              {failed
                ? "Audio sample couldn't be loaded"
                : playing
                  ? "Playing voice sample"
                  : "Sample recording"}
            </span>
          </div>
        )}

        {requiredPlanLabel && (
          <div className="mt-4 rounded-xl border border-border/70 bg-background/60 px-3 py-2.5">
            <p className="text-xs leading-5 text-muted">
              <span className="font-semibold text-foreground">
                Plan requirement:
              </span>{" "}
              {assistantName} is available for calls on the{" "}
              <span className="font-medium text-foreground">
                {requiredPlanLabel}
              </span>{" "}
              plan.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
