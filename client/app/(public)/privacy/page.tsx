
import type { Metadata } from "next";
import LegalDocument from "@/components/legal/LegalDocument";
import { contentService } from "@/services/content.service";

export const metadata: Metadata = {
  title: "Privacy Policy | Vetting Properties",
  description:
    "Read the privacy policy for Vetting Properties, operated by Affilhomes.",
  robots: {
    index: true,
    follow: true,
  },
};

export default async function PrivacyRoute() {
  const content = await contentService.getPrivacy();

  return <LegalDocument content={content} />;
}
