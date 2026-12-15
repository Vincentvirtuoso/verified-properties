"use client";

import { useEffect, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { createClient } from "@affilhomes/shared/supabase/client";
import type { Enquiry } from "@affilhomes/shared/types/enquiry";

type InquiryMessageRow = {
  id: string;
  inquiry_id: string;
  sender_id: string;
  sender_type: "viewer" | "cs_agent" | "system";
  content: string;
  sent_at: string;
};

interface Options {
  viewerId?: string;
  companyId?: string;
  selectedId?: string | null;
  enquiries: Enquiry[];
  setEnquiries: Dispatch<SetStateAction<Enquiry[]>>;
  onRefresh?: () => void;
  enabled?: boolean;
}

export function useEnquiryListRealtime({
  viewerId,
  companyId,
  selectedId,
  enquiries,
  setEnquiries,
  onRefresh,
  enabled = true,
}: Options) {
  const selectedIdRef = useRef(selectedId);
  const knownIdsRef = useRef<Set<string>>(new Set());
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    knownIdsRef.current = new Set(enquiries.map((e) => e.id));
  }, [enquiries]);

  useEffect(() => {
    onRefreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled || !viewerId) return;

    const supabase = createClient();
    let participantReady = false;
    let companyReady = !companyId;
    let cancelled = false;
    const seenIds = new Set<string>();
    const refresh = () => {
      if (!cancelled) void onRefreshRef.current?.();
    };
    const applyMessage = (row: InquiryMessageRow) => {
      if (cancelled || !row?.id || !row.inquiry_id) return;
      if (seenIds.has(row.id)) return;
      seenIds.add(row.id);
      if (seenIds.size > 500) {
        const oldest = seenIds.values().next().value;
        if (oldest) seenIds.delete(oldest);
      }

      if (!knownIdsRef.current.has(row.inquiry_id)) {
        refresh();
        return;
      }

      const isMine = row.sender_id === viewerId;
      const isSelected = row.inquiry_id === selectedIdRef.current;
      const prefix =
        row.sender_type === "system"
          ? "Assistant: "
          : isMine
            ? "You: "
            : "";
      setEnquiries((prev) =>
        prev.map((enquiry) =>
          enquiry.id === row.inquiry_id
            ? {
                ...enquiry,
                unreadCount:
                  isSelected || isMine
                    ? isSelected
                      ? 0
                      : enquiry.unreadCount
                    : enquiry.unreadCount + 1,
                lastEventPreview: `${prefix}${row.content}`,
                lastEventAt: new Date(row.sent_at),
              }
            : enquiry,
        ),
      );
    };

    const participantChannel = supabase
      .channel(`enquiry-list-${viewerId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "inquiry_messages" },
        (payload) => {
          applyMessage(payload.new as InquiryMessageRow);
        },
      )
      .subscribe((status) => {
        participantReady = status === "SUBSCRIBED";
        if (participantReady && !companyId) refresh();
      });

    const companyChannel = companyId
      ? supabase
          .channel(`company-enquiries:${companyId}`, {
            config: { private: true },
          })
          .on("broadcast", { event: "message_insert" }, ({ payload }) => {
            applyMessage(payload as InquiryMessageRow);
          })
          .subscribe((status) => {
            companyReady = status === "SUBSCRIBED";
            if (companyReady) refresh();
          })
      : null;

    const fallback = window.setInterval(() => {
      if (companyId ? !companyReady : !participantReady) refresh();
    }, 10_000);

    return () => {
      cancelled = true;
      window.clearInterval(fallback);
      supabase.removeChannel(participantChannel);
      if (companyChannel) supabase.removeChannel(companyChannel);
    };
  }, [viewerId, companyId, enabled, setEnquiries]);
}
