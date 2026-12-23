import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import "@fontsource/lato/400.css";
import "@fontsource/lato/700.css";
import "@fontsource-variable/geist-mono";
import { CSSProperties } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;
const DESCRIPTION =
  "Vetting Properties is a real estate platform for buying, selling and managing property in Nigeria.";

export const metadata: Metadata = {
  metadataBase: SITE_URL ? new URL(SITE_URL) : undefined,
  title: {
    default: process.env.NEXT_PUBLIC_APP_NAME!,
    template: `%s |  ${process.env.NEXT_PUBLIC_APP_NAME}`,
  },
  description: DESCRIPTION,
  applicationName: process.env.NEXT_PUBLIC_APP_NAME,
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    siteName: process.env.NEXT_PUBLIC_APP_NAME,
    locale: "en_NG",
    title: process.env.NEXT_PUBLIC_APP_NAME,
    description: DESCRIPTION,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: process.env.NEXT_PUBLIC_APP_NAME,
    description: DESCRIPTION,
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: process.env.NEXT_PUBLIC_APP_NAME,
  url: SITE_URL,
  description: DESCRIPTION,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en-NG"
      className="h-full antialiased"
      style={
        {
          "--font-lato-sans": '"Lato", Arial, sans-serif',
          "--font-geist-mono":
            '"Geist Mono Variable", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        } as CSSProperties
      }
    >
      <body className="min-h-full flex flex-col antialiased selection:bg-primary/20">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationJsonLd),
          }}
        />
        <SiteHeader />
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </body>
    </html>
  );
}
