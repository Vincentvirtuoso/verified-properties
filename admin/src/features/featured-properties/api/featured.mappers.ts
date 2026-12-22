import type { FeaturedCard, FeaturedRow } from "../types";

export function toFeaturedCard(row: FeaturedRow): FeaturedCard {
  const images = [...(row.property_images ?? [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0),
  );
  const first = images[0];

  return {
    id: row.id,
    title: row.title,
    location: [row.city, row.state].filter(Boolean).join(", "),
    price: row.price,
    cover: first ? { url: first.url, alt: first.alt } : null,
    photoCount: images.length,
    featuredPosition: row.featured_position,
    featuredUntil: row.featured_until,
  };
}
