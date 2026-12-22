"use client";

import { useEffect, useState } from "react";

export function useCompactOnScroll(enter = 120, exit = 48) {
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    let frame = 0;

    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const y = window.scrollY;
        setCompact((prev) => (prev ? y > exit : y > enter));
      });
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [enter, exit]);

  return compact;
}
