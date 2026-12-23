
import { aboutContent } from "@/data/about";
import { privacyContent } from "@/data/privacy";
import type {
  AboutContent,
  LegalDocumentContent,
} from "@/types/content";

export const contentService = {
  async getAbout(): Promise<AboutContent> {
    // Later: return api.get("/public/content/about");
    return aboutContent;
  },

  async getPrivacy(): Promise<LegalDocumentContent> {
    // Later: return api.get("/public/content/privacy");
    return privacyContent;
  },
};
