import { type ListingDetail } from "@/lib/listing-details";

/** Thumbnail plus title, used in the listing column of analytics tables. */
export function ListingCell({
  detail,
  fallbackId,
}: {
  detail?: ListingDetail;
  fallbackId: string;
}) {
  return (
    <div className="flex items-center gap-3">
      {!detail ? (
        <div className="h-10 w-14 shrink-0 animate-pulse rounded-md bg-skeleton" />
      ) : detail.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={detail.imageUrl}
          alt=""
          loading="lazy"
          className="h-10 w-14 shrink-0 rounded-md object-cover"
        />
      ) : (
        <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded-md bg-skeleton text-[10px] text-muted">
          No photo
        </div>
      )}
      <span className="line-clamp-2 text-foreground">
        {detail?.title ?? fallbackId.slice(0, 8)}
      </span>
    </div>
  );
}
