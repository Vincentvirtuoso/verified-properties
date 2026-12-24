"use client";

import { useEffect, useState } from "react";
import {
  AdminVideoCounts,
  documentLink,
  errorText,
  fetchAdminVideoCounts,
  fetchAdminVideos,
  postVideoToYouTube,
  reviewVideo,
  type AdminVideo,
} from "@affilhomes/shared/supabase/admin";
import { Button } from "@affilhomes/shared/ui/Button";
import {
  Empty,
  FilterChips,
  ReviewActions,
  StatusPill,
} from "@/components/ui/ReviewActions";
import { useAdminList } from "@/hooks/useAdminList";
import { Alert } from "@affilhomes/shared/ui/Alert";
import { Callout, CalloutVariant } from "@affilhomes/shared/ui/Callout";

type Filter = "pending" | "approved" | "changes_requested" | "rejected";

const QUICK_REASONS = {
  approve: [
    "Clear and accurate property walkthrough",
    "Property details match the listing",
    "Good video and audio quality",
    "Shows the property's key features",
    "Meets Affilhomes video guidelines",
  ],
  reject: [
    "Video shows a different property",
    "Misleading or inaccurate property information",
    "Inappropriate or unsafe content",
    "Contains personal or sensitive information",
    "Unusable video or audio quality",
  ],
  more_info: [
    "Please upload a clearer property walkthrough",
    "Please correct the property details shown",
    "Please remove personal or sensitive information",
    "Please improve video or audio quality",
  ],
} satisfies Partial<Record<"approve" | "reject" | "more_info", string[]>>;

type Notice = { open: boolean; message: string; variant: CalloutVariant };

export function VideosTab() {
  const [filter, setFilter] = useState<Filter>("pending");

  const { rows, error, reload } = useAdminList<AdminVideo>(
    () => fetchAdminVideos(filter),
    [filter],
  );

  const [preview, setPreview] = useState<Record<string, string>>({});
  const [watching, setWatching] = useState<string | null>(null);
  const [watchErrors, setWatchErrors] = useState<Record<string, string>>({});
  const [posting, setPosting] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>({
    open: false,
    message: "",
    variant: "info",
  });
  const [counts, setCounts] = useState<AdminVideoCounts | null>(null);

  const reloadCounts = async () => {
    try {
      setCounts(await fetchAdminVideoCounts());
    } catch {
      // Keep existing counts if refresh fails.
    }
  };

  useEffect(() => {
    void reloadCounts();
  }, []);

  const watch = async (v: AdminVideo) => {
    setWatching(v.id);
    setWatchErrors((p) => ({ ...p, [v.id]: "" }));

    try {
      const url = await documentLink(v.storagePath, "listing-videos");
      setPreview((p) => ({ ...p, [v.id]: url }));
    } catch {
      setWatchErrors((p) => ({
        ...p,
        [v.id]: "Couldn't load this video. Please try again.",
      }));
    } finally {
      setWatching(null);
    }
  };

  const hidePreview = (id: string) => {
    setPreview((p) => {
      const next = { ...p };
      delete next[id];
      return next;
    });
  };

  const show = (message: string, variant: CalloutVariant) =>
    setNotice({ open: true, message, variant });

  const post = async (id: string) => {
    setPosting(id);
    try {
      const res = await postVideoToYouTube(id);
      show(
        res.message,
        res.status === 202 ? "warning" : res.ok ? "success" : "danger",
      );
    } catch {
      show("Couldn't reach YouTube. Try again.", "danger");
    } finally {
      setPosting(null);
      reload();
    }
  };

  const decide = async (
    v: AdminVideo,
    decision: "approve" | "reject" | "more_info",
    reason: string,
  ) => {
    try {
      await reviewVideo(v.id, decision, reason);
    } catch (err) {
      // Shows database rejections, such as self-review or a non-live listing.
      show(errorText(err, "Couldn't save the decision."), "danger");
      return;
    }
    if (decision === "approve") {
      await post(v.id);
      return;
    }
    show(
      decision === "reject"
        ? "Video rejected."
        : "Changes requested from the owner.",
      "success",
    );
    reload();
  };

  useEffect(() => {
    if (!notice.open || notice.variant !== "success") return;
    const t = setTimeout(() => setNotice((n) => ({ ...n, open: false })), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  return (
    <section className="space-y-5">
      <div className="rounded-2xl border border-border bg-card p-4">
        <p className="text-sm font-semibold text-foreground">
          Video publishing guidelines
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          All videos are published to the Affilhomes YouTube channel. Only
          videos belonging to approved, live listings from verified owners can
          be approved. Sold or withdrawn listings are automatically switched to
          unlisted. Rejected videos are deleted after 30 days unless an appeal
          is open.
        </p>
      </div>

      <FilterChips<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          {
            value: "pending",
            label: "Waiting for review",
            count: counts?.pending,
          },
          {
            value: "approved",
            label: "Approved",
            count: counts?.approved,
          },
          {
            value: "changes_requested",
            label: "Changes requested",
            count: counts?.changes_requested,
          },
          {
            value: "rejected",
            label: "Rejected",
            count: counts?.rejected,
          },
        ]}
      />

      <Callout
        open={notice.open}
        variant={notice.variant}
        position="bottom-right"
        onClose={() => setNotice((n) => ({ ...n, open: false }))}
        title={
          notice.variant === "danger"
            ? "Something went wrong"
            : notice.variant === "warning"
              ? "Not posted yet"
              : "Done"
        }
      >
        {notice.message}
      </Callout>

      {!rows ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Loading videos...
        </p>
      ) : rows.length === 0 ? (
        <Empty />
      ) : (
        <ul className="space-y-3">
          {rows.map((v) => (
            <li
              key={v.id}
              className="overflow-hidden rounded-2xl border border-border bg-card"
            >
              <div className="space-y-3 p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="truncate font-semibold text-foreground">
                      {v.propertyTitle}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      {v.ownerName} ·{" "}
                      {v.ownerVerified ? "Verified owner" : "Unverified owner"}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      Listing: {v.propertyStatus}
                    </p>

                    <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                      <span
                        className="min-w-0 truncate"
                        title={v.fileName ?? "video"}
                      >
                        {v.fileName ?? "video"}
                      </span>

                      {v.sizeBytes != null && v.sizeBytes > 0 && (
                        <span className="shrink-0">
                          {(v.sizeBytes / 1024 / 1024).toFixed(1)} MB
                        </span>
                      )}
                    </div>
                  </div>

                  <StatusPill
                    tone={
                      v.status === "approved"
                        ? "success"
                        : v.status === "changes_requested"
                          ? "warning"
                          : v.status === "rejected"
                            ? "danger"
                            : "neutral"
                    }
                  >
                    {v.status.replace("_", " ")}
                  </StatusPill>
                </div>

                {v.reviewNote && (
                  <div className="rounded-xl bg-muted/20 px-3 py-2">
                    <p className="text-xs font-medium text-foreground">
                      Review note
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {v.reviewNote}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  {!v.storageDeletedAt && !preview[v.id] && (
                    <Button
                      size="sm"
                      variant="outline"
                      isLoading={watching === v.id}
                      onClick={() => watch(v)}
                    >
                      Watch video
                    </Button>
                  )}

                  {preview[v.id] && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => hidePreview(v.id)}
                    >
                      Hide preview
                    </Button>
                  )}

                  {v.youtubeVideoId && (
                    <a
                      href={`https://www.youtube.com/watch?v=${v.youtubeVideoId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      View on YouTube ({v.youtubePrivacy})
                    </a>
                  )}

                  {v.status === "approved" && !v.youtubeVideoId && (
                    <Button
                      size="sm"
                      isLoading={posting === v.id}
                      onClick={() => post(v.id)}
                    >
                      Post to YouTube
                    </Button>
                  )}
                </div>

                {watchErrors[v.id] && (
                  <p className="text-xs text-destructive">
                    {watchErrors[v.id]}
                  </p>
                )}

                {v.youtubeError && (
                  <p className="text-xs text-destructive">
                    YouTube: {v.youtubeError}
                  </p>
                )}

                {v.storageDeletedAt && (
                  <p className="text-xs text-muted-foreground">
                    Original video file deleted
                  </p>
                )}

                {preview[v.id] && (
                  <video
                    src={preview[v.id]}
                    controls
                    playsInline
                    className="aspect-video w-full rounded-xl bg-muted object-contain"
                  />
                )}
              </div>

              {v.status === "pending" && (
                <div className="border-t border-border bg-muted/20 p-4">
                  <p className="mb-3 text-xs font-semibold text-foreground">
                    Review decision
                  </p>

                  <ReviewActions
                    labels={{ more_info: "Request changes" }}
                    quickReasons={QUICK_REASONS}
                    onDecide={(decision, reason) => decide(v, decision, reason)}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
