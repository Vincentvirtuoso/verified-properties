import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "i.pravatar.cc" },
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "www.facebook.com" },
      { protocol: "https", hostname: "www.google.com" },
      {
        protocol: "https",
        hostname: "igebqxbmrhpxadkthgwk.supabase.co",
        port: "",
        pathname: "/storage/v1/object/public/**",
      },
    ],
    qualities: [75, 90],
    minimumCacheTTL: 60 * 60 * 24,
  },
  transpilePackages: ["@affilhomes/shared"],
  async redirects() {
    return [
      {
        source: "/my-listings",
        destination: "/dashboard?tab=listings",
        permanent: true,
      },
      {
        source: "/dashboard/analytics",
        destination: "/dashboard?tab=analytics",
        permanent: true,
      },
      {
        source: "/dashboard/ai-plans",
        destination: "/dashboard?tab=plans",
        permanent: true,
      },
      {
        source: "/dashboard/boost-listing",
        destination: "/dashboard?tab=listings",
        permanent: true,
      },
      {
        source: "/brokerage",
        destination: "/dashboard?tab=role",
        permanent: true,
      },
      {
        source: "/surveys",
        destination: "/dashboard?tab=role",
        permanent: true,
      },
      {
        source: "/tenants",
        destination: "/dashboard?tab=role",
        permanent: true,
      },
      {
        source: "/documents",
        destination: "/dashboard?tab=role",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
