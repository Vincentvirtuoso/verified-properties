import { FeaturedManager } from "@/features/featured-properties";
import {
  getFeaturedProperties,
  searchFeaturableProperties,
} from "@/features/featured-properties/api/featured.queries";

export default async function FeaturedPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; id?: string }>;
}) {
  const { q = "", id = null } = await searchParams;

  const [featured, candidates] = await Promise.all([
    getFeaturedProperties(),
    searchFeaturableProperties(q),
  ]);

  return (
    <FeaturedManager
      featured={featured}
      candidates={candidates}
      query={q}
      highlightId={id}
    />
  );
}
