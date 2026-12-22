"use client";
import { useEffect, useState } from "react";

type Remaining = { days: number; hours: number; mins: number; secs: number };

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MIN = 60_000;

function remainingFrom(endMs: number, nowMs: number): Remaining | null {
  const distance = endMs - nowMs;
  if (!Number.isFinite(distance) || distance <= 0) return null;
  return {
    days: Math.floor(distance / DAY),
    hours: Math.floor((distance % DAY) / HOUR),
    mins: Math.floor((distance % HOUR) / MIN),
    secs: Math.floor((distance % MIN) / 1000),
  };
}

interface CountdownTimerProps {
  /** ISO 8601 end time from the database, e.g. "2026-12-29T00:00:00+01:00" */
  endsAt: string;
  /** serverNow - Date.now() at fetch time, so the countdown follows server time */
  serverOffsetMs?: number;
  onEnd?: () => void;
}

const CountdownTimer = ({
  endsAt,
  serverOffsetMs = 0,
  onEnd,
}: CountdownTimerProps) => {
  const endMs = new Date(endsAt).getTime();
  // Start empty so server and client markup match; fill in on mount.
  const [remaining, setRemaining] = useState<Remaining | null | "pending">(
    "pending",
  );

  useEffect(() => {
    let id: ReturnType<typeof setInterval> | undefined;

    const tick = () => {
      const next = remainingFrom(endMs, Date.now() + serverOffsetMs);
      setRemaining(next);
      if (!next) {
        if (id !== undefined) clearInterval(id);
        onEnd?.();
      }
    };

    tick(); // no 1-second delay before the first value
    id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endMs, serverOffsetMs, onEnd]);

  if (remaining === "pending") {
    return <div className="mt-4 h-12" aria-hidden="true" />;
  }
  if (remaining === null) {
    return (
      <p className="mt-4 text-sm font-semibold text-muted">
        This offer has ended.
      </p>
    );
  }

  return (
    <div className="mt-4 flex items-center justify-center gap-2 md:gap-4 lg:justify-start">
      <TimeUnit val={remaining.days} label="Days" />
      <Sep />
      <TimeUnit val={remaining.hours} label="Hrs" />
      <Sep />
      <TimeUnit val={remaining.mins} label="Min" />
      <Sep />
      <TimeUnit val={remaining.secs} label="Sec" />
    </div>
  );
};

export default CountdownTimer;

const Sep = () => (
  <span aria-hidden="true" className="animate-pulse font-bold text-foreground">
    :
  </span>
);

const TimeUnit = ({ val, label }: { val: number; label: string }) => (
  <div className="flex min-w-17.5 flex-col items-center px-3 py-2">
    <span className="text-2xl font-black leading-none tabular-nums text-foreground md:text-3xl">
      {val.toString().padStart(2, "0")}
    </span>
    <span className="mt-1 text-[10px] font-bold uppercase tracking-widest text-foreground/70">
      {label}
    </span>
  </div>
);
