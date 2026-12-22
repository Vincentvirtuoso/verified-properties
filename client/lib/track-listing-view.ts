"use client";

import { useEffect } from "react";
import { createClient } from "@affilhomes/shared/supabase/client";

const DEVICE_KEY = "affilhomes_device_id";

/**
 * Anonymous device ID: a random UUID created once per browser.
 * Not derived from fingerprinting. Returns null if storage is unavailable.
 */
function getDeviceId(): string | null {
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

/**
 * Records one view when a listing page mounts.
 * The server skips the holder's and company members' own views and
 * counts at most one view per viewer per listing per day, so repeat
 * mounts are safe.
 */
export function useTrackListingView(listingId: string | undefined) {
  useEffect(() => {
    if (!listingId) return;

    const supabase = createClient();
    const deviceId = getDeviceId();

    supabase
      .rpc("record_listing_event", {
        p_listing_id: listingId,
        p_device_id: deviceId,
      })
      .then(({ error }) => {
        // Tracking must never break the listing page.
        if (error) console.debug("View not recorded:", error.message);
      });
  }, [listingId]);
}
