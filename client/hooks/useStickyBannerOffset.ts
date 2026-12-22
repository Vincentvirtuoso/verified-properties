"use client";

import { useEffect } from "react";
import { useBannerHeightContext } from "@/contexts/BannerHeightContext";

const MOBILE_GAP = 10;
const DESKTOP_GAP = 28;
const DESKTOP_QUERY = "(min-width: 1024px)";

/**
 * Sets --banner-navbar-height so sticky elements sit below the banner and navbar.
 * Move this into the layout later so every page gets it, not just the dashboard.
 */
export function useStickyBannerOffset() {
  const { bannerHeight } = useBannerHeightContext();

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY);

    const update = () => {
      const gap = mq.matches ? DESKTOP_GAP : MOBILE_GAP;
      document.documentElement.style.setProperty(
        "--banner-navbar-height",
        `${bannerHeight + gap}px`,
      );
    };

    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [bannerHeight]);
}
