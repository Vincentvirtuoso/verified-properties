import type { ReactNode } from "react";
import { formatPrice } from "@affilhomes/shared/utils";
import { ListingThumb, ThumbImage } from "./ListingThumb";

type Props = {
  title: string;
  description?: ReactNode;
  location: string;
  price: number;
  image?: ThumbImage | null;
  imageCount?: number;
  /** Right-aligned badge area, e.g. a status pill or a featured badge. */
  badge?: ReactNode;
  /** Extra lines below the summary, e.g. owner or document progress. */
  meta?: ReactNode;
  /** Optional title link (public site: detail page; admin: new tab). */
  titleSlot?: ReactNode;
};

export function PropertySummary({
  title,
  description,
  location,
  price,
  image,
  imageCount,
  badge,
  meta,
  titleSlot,
}: Props) {
  return (
    <div className="space-y-4">
      <div className="flex min-w-0 items-start gap-3">
        <ListingThumb
          image={image as ThumbImage | null | undefined}
          title={title}
          count={imageCount}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1 min-w-0">
              <h3 className="truncate font-semibold text-foreground">
                {titleSlot ?? title}
              </h3>
              {description && (
                <p className="truncate text-sm text-muted-foreground line-clamp-3">
                  {description}
                </p>
              )}
            </div>
            {badge}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{location}</p>
          <p className="mt-0.5 text-sm font-medium tabular-nums text-foreground">
            {formatPrice(price)}
          </p>
        </div>
      </div>
      {meta}
    </div>
  );
}
