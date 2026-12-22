"use client";

import { LuStar } from "react-icons/lu";
import { HomeSection, SectionBody } from "./HomeSection";
import type { useHomeCollection } from "@/hooks/useHomeCollection";

type Collection = ReturnType<typeof useHomeCollection>;

export function FeaturedSection({ featured }: { featured: Collection }) {
  return (
    <HomeSection
      id="featured"
      title="Featured Properties"
      description="Hand-picked listings from verified owners across Nigeria."
      icon={<LuStar className="text-xl" />}
    >
      <SectionBody
        isLoading={featured.isLoading}
        error={featured.error}
        properties={featured.items}
        onRetry={featured.reload}
        emptyTitle="No featured properties right now"
        emptyMessage="New featured listings are added regularly. Browse everything on the market in the meantime."
        viewAllHref="/properties"
        viewAllLabel="Browse all properties"
      />
    </HomeSection>
  );
}
