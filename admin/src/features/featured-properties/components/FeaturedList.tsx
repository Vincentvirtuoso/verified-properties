"use client";

import { LuArrowDown, LuArrowUp, LuX } from "react-icons/lu";
import { PropertySummary } from "@affilhomes/shared/ui/PropertySummary";
import { StatusPill } from "@/components/ui/ReviewActions";
import type { FeaturedCard } from "../types";
import { formatEndDate } from "../utils";
import { IconButton } from "@affilhomes/shared/ui/Button";

type Props = {
  rows: FeaturedCard[];
  pending: boolean;
  onMove: (index: number, dir: -1 | 1) => void;
  onRemove: (id: string) => void;
};

export function FeaturedList({ rows, pending, onMove, onRemove }: Props) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No properties are featured yet.
      </p>
    );
  }

  return (
    <ol className="space-y-3">
      {rows.map((p, i) => (
        <li
          key={p.id}
          className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4"
        >
          <span
            aria-hidden="true"
            className="w-6 shrink-0 text-center text-sm font-semibold tabular-nums text-muted-foreground"
          >
            {i + 1}
          </span>

          <div className="min-w-0 flex-1">
            <PropertySummary
              title={p.title}
              location={p.location}
              price={p.price}
              image={p.cover}
              imageCount={p.photoCount}
              description={<EndsBadge until={p.featuredUntil} />}
            />
          </div>

          <div className="flex shrink-0 flex-col gap-1.5">
            <IconButton
              label={`Move ${p.title} up`}
              disabled={pending || i === 0}
              onClick={() => onMove(i, -1)}
              variant="outline"
              icon={<LuArrowUp size={14} aria-hidden="true" />}
            />
            <IconButton
              label={`Move ${p.title} down`}
              disabled={pending || i === rows.length - 1}
              onClick={() => onMove(i, 1)}
              variant="outline"
              icon={<LuArrowDown size={14} aria-hidden="true" />}
            />
            <IconButton
              label={`Remove ${p.title} from featured`}
              disabled={pending}
              onClick={() => onRemove(p.id)}
              variant="danger"
              icon={<LuX size={14} aria-hidden="true" />}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

function EndsBadge({ until }: { until: string | null }) {
  return until ? (
    <StatusPill tone="success">Ends {formatEndDate(until)}</StatusPill>
  ) : (
    <StatusPill tone="neutral">No end date</StatusPill>
  );
}

// function IconButton({
//   label,
//   disabled,
//   onClick,
//   destructive,
//   children,
// }: {
//   label: string;
//   disabled?: boolean;
//   onClick: () => void;
//   destructive?: boolean;
//   children: React.ReactNode;
// }) {
//   return (
//     <button
//       type="button"
//       aria-label={label}
//       title={label}
//       disabled={disabled}
//       onClick={onClick}
//       className={
//         "inline-flex size-8 items-center justify-center rounded-lg border border-border " +
//         "text-muted-foreground transition-colors hover:text-foreground " +
//         "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
//         "disabled:pointer-events-none disabled:opacity-40 " +
//         (destructive
//           ? "hover:border-destructive hover:text-destructive"
//           : "hover:border-primary hover:text-primary")
//       }
//     >
//       {children}
//     </button>
//   );
// }
