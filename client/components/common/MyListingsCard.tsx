"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { PopulatedProperty } from "@affilhomes/shared/types";
import { errorText } from "@affilhomes/shared/supabase/admin";
import {
  deleteMyVideo,
  uploadListingVideo,
  type AppealSubject,
  type MyAppeal,
  type MyVideo,
} from "@affilhomes/shared/supabase";
import { formatPrice } from "@/lib/formatters";
import { Button } from "@affilhomes/shared/ui/Button";
import { ListingThumb } from "@affilhomes/shared/ui/ListingThumb";
import { AppealRow } from "@/components/common/AppealRow";
import { useConfirm } from "@/contexts/ConfirmDialog";
import { cn } from "@/utils";
import {
  LuVideo,
  LuExternalLink,
  LuLoaderCircle,
  LuTrash2,
  LuUpload,
  LuInfo,
  LuCircleAlert,
  LuRocket,
} from "react-icons/lu";
import { Alert } from "@affilhomes/shared/ui/Alert";
import { boostDaysLeft, formatBoostEnd, isBoosted } from "@/utils/helpers";
import { FiZap } from "react-icons/fi";

export type StateKey =
  | "live"
  | "pending"
  | "attention"
  | "hidden"
  | "draft"
  | "closed";

export type Bucket = "all" | StateKey;

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  active: "Live",
  inactive: "Hidden",
  sold: "Sold",
  rented: "Rented",
};

const VIDEO_LABEL: Record<string, string> = {
  pending: "Video waiting for review",
  approved: "Video approved",
  rejected: "Video rejected",
  changes_requested: "Video changes requested",
};

const BADGE_STYLE: Record<StateKey, string> = {
  live: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  pending: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  attention: "bg-destructive/10 text-destructive",
  hidden: "bg-muted/40 text-muted",
  draft: "bg-muted/40 text-muted",
  closed: "bg-muted/40 text-muted",
};

const ACCENT_STYLE: Record<StateKey, string> = {
  live: "border-l-emerald-500",
  pending: "border-l-amber-500",
  attention: "border-l-destructive",
  hidden: "border-l-border",
  draft: "border-l-border",
  closed: "border-l-border",
};

export function getRejectedDocs(p: PopulatedProperty) {
  return (p.documents ?? []).filter(
    (d) => d.reviewStatus === "rejected" || d.reviewStatus === "more_info",
  );
}

export function getBucket(p: PopulatedProperty): StateKey {
  const review = p.reviewStatus ?? "none";
  if (
    review === "rejected" ||
    review === "changes_requested" ||
    getRejectedDocs(p).length > 0
  )
    return "attention";
  if (review === "pending") return "pending";
  if (p.status === "active") return "live";
  if (p.status === "inactive") return "hidden";
  if (p.status === "sold" || p.status === "rented") return "closed";
  return "draft";
}

export function getBadgeLabel(p: PopulatedProperty): string {
  const review = p.reviewStatus ?? "none";
  if (review === "pending") return "Waiting for review";
  if (review === "rejected") return "Rejected";
  if (review === "changes_requested") return "Changes requested";
  return STATUS_LABEL[p.status] ?? p.status;
}

interface MyListingsCardProps {
  listing: PopulatedProperty;
  bucket: StateKey;
  videos?: MyVideo[];
  canPublish: boolean;
  isBusy: boolean;
  userId: string;
  disabled: boolean;
  isOwner?: boolean;
  ownerName?: string;
  enquiries?: number;
  openAppeal?: (type: AppealSubject, id: string) => MyAppeal | undefined;
  onToggle: () => void;
  onAppeal?: (type: AppealSubject, id: string) => void;
  onReload?: () => void;
  onBoost?: () => void;
}

export function MyListingsCard({
  listing: p,
  bucket,
  videos,
  canPublish,
  isBusy,
  userId,
  disabled,
  isOwner = true,
  ownerName,
  enquiries,
  openAppeal,
  onToggle,
  onAppeal,
  onReload,
  onBoost,
}: MyListingsCardProps) {
  const review = p.reviewStatus ?? "none";
  const rejectedDocs = getRejectedDocs(p);
  const canToggle =
    isOwner &&
    (p.status === "draft" ||
      p.status === "inactive" ||
      p.status === "active") &&
    review !== "pending";
  const boosted = isOwner && isBoosted(p);
  const canBoost = isOwner && p.status === "active" && !!onBoost;
  const needsAttention = bucket === "attention";

  return (
    <li
      className={`space-y-4 rounded-2xl border border-border bg-card p-5 shadow-sm ${ACCENT_STYLE[bucket]}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-foreground">
            {p.status === "active" ? (
              <Link href={`/properties/${p.slug}`} className="hover:underline">
                {p.title}
              </Link>
            ) : (
              p.title
            )}
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {p.location?.city} ·{" "}
            {formatPrice(p.price, { currency: p.currency })}
            {ownerName && <> · by {ownerName}</>}
            {enquiries !== undefined && (
              <>
                {" "}
                · {enquiries} enquir{enquiries === 1 ? "y" : "ies"}
              </>
            )}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${BADGE_STYLE[bucket]}`}
          >
            {getBadgeLabel(p)}
          </span>
          {boosted && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary">
              <FiZap className="h-3 w-3" />
              Boosted
            </span>
          )}
        </div>
      </div>

      {boosted && p.boostEndsAt && (
        <div className="flex items-start gap-3 rounded-xl bg-primary/5 p-3 text-sm">
          <FiZap className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 space-y-0.5">
            <p className="font-medium text-foreground">
              Boosted until {formatBoostEnd(p.boostEndsAt)}
              <span className="font-normal text-muted">
                {" "}
                · {boostDaysLeft(p.boostEndsAt)}{" "}
                {boostDaysLeft(p.boostEndsAt) === 1 ? "day" : "days"} left
              </span>
            </p>
            <p className="text-xs text-muted">
              A boost gives your listing a head start in the listings. It
              doesn&apos;t guarantee the first position, since newer listings
              can still appear above it.
            </p>
          </div>
        </div>
      )}

      {p.image && (
        <ListingThumb
          image={{ url: p.image, alt: p.title }}
          title={p.title}
          count={p.gallery ? p.gallery.length : 1}
        />
      )}

      {bucket === "pending" && (
        <p className="text-sm text-muted">
          Our team is reviewing this listing.
        </p>
      )}

      {p.reviewNote && review !== "approved" && (
        <p className="text-sm text-muted">Note from our team: {p.reviewNote}</p>
      )}

      {needsAttention && (
        <div className="space-y-3 rounded-xl bg-destructive/5 p-4 text-sm">
          <p className="font-medium text-destructive">
            {review === "changes_requested"
              ? "Changes requested"
              : review === "rejected"
                ? "This listing was rejected"
                : "Some documents need attention"}
          </p>
          {rejectedDocs.map((d) => (
            <div key={d.id} className="space-y-2">
              <p className="text-muted">
                Document &quot;{d.title ?? d.type}&quot;:{" "}
                {d.reviewStatus === "rejected"
                  ? "rejected"
                  : "more info needed"}
                {d.reviewNote ? ` — ${d.reviewNote}` : ""}
              </p>
              {d.reviewStatus === "rejected" && d.id && (
                <AppealRow
                  open={!!openAppeal?.("property_document", d.id)}
                  onAppeal={() => onAppeal?.("property_document", d.id!)}
                  subject="Document"
                />
              )}
            </div>
          ))}
          {(review === "rejected" || review === "changes_requested") && (
            <AppealRow
              open={!!openAppeal?.("listing", p._id)}
              onAppeal={() => onAppeal?.("listing", p._id)}
              subject="Listing"
            />
          )}
        </div>
      )}

      {canToggle && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-xs text-muted">
            {p.status === "active"
              ? "Visible to buyers"
              : p.status === "inactive"
                ? "Not visible to buyers"
                : ""}
          </span>
          <Button
            size="sm"
            variant={p.status === "active" ? "outline" : "primary"}
            disabled={(p.status !== "active" && !canPublish) || isBusy}
            isLoading={isBusy}
            onClick={onToggle}
          >
            {p.status === "active"
              ? "Hide listing"
              : review === "approved"
                ? "Show again"
                : "Submit for review"}
          </Button>
        </div>
      )}

      {canBoost && (
        <Button
          size="sm"
          variant="outline"
          onClick={onBoost}
          leftIcon={<LuRocket className="h-4 w-4" />}
        >
          {boosted ? "Extend boost" : "Boost"}
        </Button>
      )}

      {isOwner && videos !== undefined && (
        <details className="group rounded-xl bg-muted/20 px-4 py-3 text-sm">
          <summary className="flex cursor-pointer list-none items-center justify-between text-foreground">
            <span className="font-medium">Video tour</span>
            <span className="text-xs text-muted group-open:hidden">
              {videos.length > 0 ? `${videos.length} uploaded` : "Add one"}
            </span>
          </summary>
          <div className="mt-3 border-t border-muted/40 pt-2">
            <VideoSection
              userId={userId}
              propertyId={p._id}
              videos={videos}
              disabled={disabled}
              openAppealFor={(id) => !!openAppeal?.("video", id)}
              onAppeal={(id) => onAppeal?.("video", id)}
              onChange={onReload ?? (() => {})}
            />
          </div>
        </details>
      )}
    </li>
  );
}

function VideoSection({
  userId,
  propertyId,
  videos,
  disabled,
  openAppealFor,
  onAppeal,
  onChange,
}: {
  userId: string;
  propertyId: string;
  videos: MyVideo[];
  disabled: boolean;
  openAppealFor: (id: string) => boolean;
  onAppeal: (id: string) => void;
  onChange: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { confirm } = useConfirm();

  const hasActive = videos.some(
    (v) => v.status === "pending" || v.status === "approved",
  );

  const pick = async (file: File | undefined) => {
    if (!file) return;

    if (!file.type.startsWith("video/")) {
      setError("Please select a valid video file.");
      return;
    }

    setUploading(true);
    setError(null);

    try {
      await uploadListingVideo(userId, propertyId, file);
      onChange();
    } catch (e) {
      setError(errorText(e, "Upload failed."));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async (id: string) => {
    const confirmed = await confirm({
      title: "Remove this video?",
      message: "It will be removed from this listing. This can't be undone.",
      confirmLabel: "Remove video",
      cancelLabel: "Keep video",
      variant: "danger",
    });

    if (!confirmed) return;

    setRemoving(id);
    setError(null);

    try {
      await deleteMyVideo(id);
      onChange();
    } catch (e) {
      setError(errorText(e, "Unable to remove this video."));
    } finally {
      setRemoving(null);
    }
  };

  const statusStyle = (status: MyVideo["status"]) => {
    switch (status) {
      case "approved":
        return "bg-success/10 text-success";
      case "pending":
        return "bg-warning/10 text-warning";
      case "rejected":
        return "bg-destructive/10 text-destructive";
      default:
        return "bg-muted/10 text-muted";
    }
  };

  return (
    <div className="space-y-4">
      {/* Section heading */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Property videos
          </h3>
          <p className="mt-1 text-xs text-muted">
            Manage video tours submitted for this listing.
          </p>
        </div>

        {videos.length > 0 && (
          <span className="shrink-0 rounded-full bg-muted/10 px-2.5 py-1 text-xs font-medium text-muted">
            {videos.length} {videos.length === 1 ? "video" : "videos"}
          </span>
        )}
      </div>

      {/* Video list */}
      {videos.length > 0 && (
        <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {videos.map((v) => {
            const isYouTube = !!v.youtubeVideoId;
            const isRemoving = removing === v.id;

            return (
              <div key={v.id} className="space-y-3 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted/10 text-muted">
                    <LuVideo className="h-5 w-5" />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {v.fileName ?? "Property video"}
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-medium",
                          isYouTube
                            ? "bg-success/10 text-success"
                            : statusStyle(v.status),
                        )}
                      >
                        {isYouTube ? "Published" : VIDEO_LABEL[v.status]}
                      </span>

                      {isYouTube && (
                        <span className="text-xs text-muted">
                          {v.youtubePrivacy === "public"
                            ? "Public on YouTube"
                            : "Unlisted on YouTube"}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isYouTube && (
                      <a
                        href={`https://www.youtube.com/watch?v=${v.youtubeVideoId}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/10"
                      >
                        Watch
                        <LuExternalLink className="h-3 w-3" />
                      </a>
                    )}

                    {!isYouTube && v.status !== "approved" && (
                      <button
                        type="button"
                        disabled={isRemoving}
                        onClick={() => remove(v.id)}
                        className="rounded-lg p-2 text-muted transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                        aria-label={`Remove ${v.fileName ?? "video"}`}
                      >
                        {isRemoving ? (
                          <LuLoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <LuTrash2 className="h-4 w-4" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Review feedback */}
                {v.reviewNote && v.status !== "approved" && (
                  <div className="rounded-lg bg-muted/5 px-3 py-2.5">
                    <p className="text-xs font-medium text-foreground">
                      Review feedback
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">
                      {v.reviewNote}
                    </p>
                  </div>
                )}

                {/* Rejection and appeal */}
                {v.status === "rejected" && !v.storageDeletedAt && (
                  <div className="space-y-2">
                    <p className="text-xs leading-relaxed text-muted">
                      Rejected videos are retained for 30 days to allow appeals,
                      after which they are deleted.
                    </p>

                    <AppealRow
                      open={openAppealFor(v.id)}
                      onAppeal={() => onAppeal(v.id)}
                      subject="Video"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Upload area */}
      {!hasActive && (
        <>
          <input
            ref={input}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(e) => pick(e.target.files?.[0])}
          />

          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => input.current?.click()}
            className={cn(
              "group flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-border bg-muted/5 px-5 py-7 text-center transition-colors",
              "hover:border-primary/50 hover:bg-primary/[0.03]",
              "disabled:cursor-not-allowed disabled:opacity-50",
            )}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-transform group-hover:scale-105">
              {uploading ? (
                <LuLoaderCircle className="h-5 w-5 animate-spin" />
              ) : (
                <LuUpload className="h-5 w-5" />
              )}
            </span>

            <span className="mt-3 text-sm font-semibold text-foreground">
              {uploading ? "Uploading video..." : "Upload a video tour"}
            </span>

            <span className="mt-1 text-xs text-muted">
              {uploading
                ? "Please keep this page open while your video uploads."
                : "Choose a video from your device"}
            </span>

            {!uploading && (
              <span className="mt-3 text-[11px] text-muted">
                Maximum file size: 500 MB
              </span>
            )}
          </button>

          <p className="text-xs leading-relaxed text-muted">
            Our team reviews submitted videos before publishing them on the
            Affilhomes YouTube channel.
          </p>
        </>
      )}

      {/* Active video notice */}
      {hasActive && (
        <div className="flex items-start gap-2 rounded-xl bg-muted/5 p-3">
          <LuInfo className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          <p className="text-xs leading-relaxed text-muted">
            You already have a video pending review or approved for this
            listing. You can upload another after it is no longer active.
          </p>
        </div>
      )}

      {error && <Alert>{error}</Alert>}
    </div>
  );
}
