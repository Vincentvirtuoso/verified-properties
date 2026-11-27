import type { MetadataRoute } from "next";

const PUBLIC_ROUTES = [
  "",
  "/about",
  "/services",
  "/credentials",
  "/contact",
  "/legal-consultants",
  "/privacy",
  "/terms",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL;
  if (!base) return [];
  return PUBLIC_ROUTES.map((path) => ({
    url: `${base}${path}`,
    changeFrequency: "monthly",
    priority: path === "" ? 1 : 0.7,
  }));
}
