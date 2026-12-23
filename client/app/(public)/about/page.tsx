
import type { Metadata } from "next";
import AboutPage from "@/components/about/AboutPage";
import { contentService } from "@/services/content.service";

export const metadata: Metadata = {
  title: "About Us | Verified Properties",
  description:
    "Learn about Affilhomes, the company behind Verified Properties, and our mission to make real estate transactions easier, safer and more transparent.",
  robots: {
    index: true,
    follow: true,
  },
};

export default async function AboutRoute() {
  const content = await contentService.getAbout();

  return <AboutPage content={content} />;
}
