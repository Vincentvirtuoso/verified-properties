// components/home/DealsSection.tsx
"use client";

import { LuClock, LuTag } from "react-icons/lu";
import Countdown from "@affilhomes/shared/ui/Countdown";
import { HomeSection, SectionBody } from "./HomeSection";
import type { useHomeCollection } from "@/hooks/useHomeCollection";

type Collection = ReturnType<typeof useHomeCollection>;

export function DealsSection({ deals }: { deals: Collection }) {
  if (!deals.isLoading && !deals.error && deals.items.length === 0) return null;

  const endsAt = deals.items[0]?.discount?.endsAt ?? null;
  const aside = endsAt ? (
    <div
      role="timer"
      aria-label="Time remaining on the next deal"
      className="w-full lg:w-auto"
    >
      <p className="mb-3 flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted lg:justify-start">
        <LuClock aria-hidden="true" className="text-sm" />
        Next deal ends in
      </p>
      <div className="flex justify-center lg:justify-start">
        <Countdown
          endsAt={endsAt}
          serverOffsetMs={deals.serverOffsetMs}
          onEnd={deals.reload}
        />
      </div>
    </div>
  ) : null;

  return (
    <HomeSection
      id="deals"
      title="Featured Deals"
      description="Discounted listings, with prices that go back up when the offer ends."
      icon={<LuTag className="text-xl" />}
      aside={aside}
    >
      <SectionBody
        isLoading={deals.isLoading}
        error={deals.error}
        properties={deals.items}
        onRetry={deals.reload}
        emptyTitle="No active deals"
        emptyMessage="Discounted listings will appear here."
        viewAllHref="/properties/?type=deals"
        viewAllLabel="View all deals"
      />
    </HomeSection>
  );
}
