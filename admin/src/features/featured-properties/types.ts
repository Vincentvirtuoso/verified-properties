export type PropertyImageRow = {
  url: string;
  alt: string | null;
  sort_order: number | null;
};

export type FeaturedRow = {
  id: string;
  title: string;
  city: string | null;
  state: string | null;
  status: string;
  review_status: string;
  tier: "featured" | "standard";
  featured_position: number | null;
  featured_until: string | null;
  price: number;
  property_images: PropertyImageRow[] | null;
};

export type FeaturedCard = {
  id: string;
  title: string;
  location: string;
  price: number;
  cover: { url: string; alt: string | null } | null;
  photoCount: number;
  featuredPosition: number | null;
  featuredUntil: string | null;
};

export type ActionResult = { ok: true } | { ok: false; error: string };
