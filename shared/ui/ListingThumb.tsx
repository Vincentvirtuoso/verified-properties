import { useState } from "react";
import { LuImage } from "react-icons/lu";

export type ThumbImage = { url: string; alt?: string | null };

type Props = {
  image?: ThumbImage | null;
  title: string;
  /** Total photos on the listing. Values below 1 are treated as 1. */
  count?: number;
  className?: string;
};

export function ListingThumb({
  image,
  title,
  count = 1,
  className = "",
}: Props) {
  // Track the failed URL, not a boolean, so a replaced image gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const url = image?.url && image.url !== failedUrl ? image.url : null;
  const total = Math.max(1, Math.floor(count));
  const extra = total - 1;
  const stackDepth = url ? Math.min(extra, 2) : 0;

  return (
    <div className={`relative w-30 shrink-0 pb-2 pr-2 ${className}`}>
      {stackDepth >= 2 && (
        <div
          aria-hidden="true"
          className="absolute left-0 top-0 aspect-4/3 w-28 translate-x-2 translate-y-2 rounded-xl bg-secondary ring-1 ring-muted/20"
        />
      )}
      {stackDepth >= 1 && (
        <div
          aria-hidden="true"
          className="absolute left-0 top-0 aspect-4/3 w-28 translate-x-1 translate-y-1 rounded-xl bg-card ring-1 ring-muted/30"
        />
      )}

      <div className="relative aspect-4/3 w-28 overflow-hidden rounded-xl bg-secondary ring-1 ring-border/50">
        {url ? (
          <img
            src={url}
            alt={image?.alt || `Photo of ${title}`}
            loading="lazy"
            decoding="async"
            onError={() => setFailedUrl(url)}
            className="size-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex size-full items-center justify-center text-muted-foreground"
          >
            <LuImage size={20} />
          </div>
        )}

        {url && extra > 0 && (
          <span className="absolute bottom-1.5 right-1.5 rounded-md bg-background/80 px-1.5 py-0.5 text-[10px] font-medium tabular-nums backdrop-blur">
            +{extra}
            <span className="sr-only"> more photos</span>
          </span>
        )}
      </div>
    </div>
  );
}
