
import type { LegalDocumentContent } from "@/types/content";

export const privacyContent: LegalDocumentContent = {
  title: "Affilhomes Privacy Policy",
  lastUpdated: "2026-12-23",
  version: "1.0",

  sections: [
    { id: "introduction", title: "Introduction", blocks: [] },
    { id: "information-we-collect", title: "Information We Collect", blocks: [] },
    { id: "how-we-use-information", title: "How We Use Information", blocks: [] },
    { id: "transaction-records", title: "Transaction Records and Conversations", blocks: [] },
    { id: "sharing-information", title: "Sharing of Personal Information", blocks: [] },
    { id: "data-protection", title: "Data Protection and Security", blocks: [] },
    { id: "cookies", title: "Cookies and Tracking Technologies", blocks: [] },
    { id: "data-retention", title: "Data Retention", blocks: [] },
    { id: "privacy-rights", title: "Your Privacy Rights", blocks: [] },
    { id: "third-party-services", title: "Third-Party Websites and Services", blocks: [] },
    { id: "childrens-privacy", title: "Children's Privacy", blocks: [] },
    { id: "policy-changes", title: "Changes to This Policy", blocks: [] },
    {
      id: "privacy-contact",
      title: "Contact Us About Privacy",
      blocks: [
        {
          type: "paragraph",
          content: "Company: Affilhomes",
        },
        {
          type: "paragraph",
          content: "Email: affilhomesltd@gmail.com",
        },
        {
          type: "paragraph",
          content: "Phone: 0707 766 555 7391",
        },
        {
          type: "paragraph",
          content: "Address: 8a, Dar-Es-Salam, Wuse 2, Abuja",
        },
      ],
    },
  ],
};
