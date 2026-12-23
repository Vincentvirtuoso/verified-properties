
import type {
  LegalBlock,
  LegalDocumentContent,
} from "@/types/content";

const paragraph = (content: string): LegalBlock => ({
  type: "paragraph",
  content,
});

const subheading = (content: string): LegalBlock => ({
  type: "subheading",
  content,
});

const list = (...items: string[]): LegalBlock => ({
  type: "list",
  items,
});

export const privacyContent: LegalDocumentContent = {
  title: "Affilhomes Privacy Policy",
  lastUpdated: "2026-12-23",
  version: "1.0",

  sections: [
    {
      id: "introduction",
      title: "Introduction",
      blocks: [
        paragraph("Welcome to Affilhomes."),

        paragraph(
          "At Affilhomes, we respect your privacy and are committed to protecting the personal information you share with us when using our website, marketplace and related services."
        ),

        paragraph(
          "This Privacy Policy explains how we collect, use, store, process and protect your personal information when you access or use our platform."
        ),

        paragraph(
          "By using our marketplace, you acknowledge that you have read this Privacy Policy."
        ),

        paragraph(
          "Affilhomes is committed to handling personal information in accordance with applicable data protection laws, including the Nigeria Data Protection Act 2023."
        ),
      ],
    },

    {
      id: "information-we-collect",
      title: "Information We Collect",
      blocks: [
        paragraph(
          "To provide our services effectively, we may collect the following categories of information:"
        ),

        subheading("A. Personal Information"),

        paragraph("This may include:"),

        list(
          "Full name.",
          "Phone number.",
          "Email address.",
          "Residential or contact address.",
          "Account registration details."
        ),

        subheading("B. Property Search Information"),

        paragraph(
          "We may collect information relating to your property interests, including:"
        ),

        list(
          "Preferred property locations.",
          "Property types.",
          "Rental or purchase preferences.",
          "Search history and saved property listings.",
          "Property enquiries and interactions."
        ),

        subheading("C. Transaction Information"),

        paragraph(
          "To support our transaction follow-up services, we may maintain records of:"
        ),

        list(
          "Property transaction activities.",
          "Conversations and enquiries conducted through our platform.",
          "Transaction progress and related updates.",
          "Documents or information voluntarily submitted in connection with a transaction."
        ),

        subheading("D. Technical Information"),

        paragraph(
          "When you access our platform, certain technical information may be collected, including:"
        ),

        list(
          "Device information.",
          "Browser type.",
          "IP address.",
          "Log information.",
          "Cookies and similar technologies, where enabled."
        ),
      ],
    },

    {
      id: "how-we-use-information",
      title: "How We Use Your Information",
      blocks: [
        paragraph(
          "Affilhomes collects and processes personal information for legitimate business and service-related purposes, including:"
        ),

        list(
          "Creating and managing user accounts.",
          "Providing property search and discovery services.",
          "Connecting users with property owners, agents and real estate professionals.",
          "Maintaining transaction records and follow-up activities.",
          "Providing customer support and responding to enquiries.",
          "Facilitating access to relevant legal guidance.",
          "Improving marketplace functionality and user experience.",
          "Communicating important service updates.",
          "Detecting suspicious activities, fraud and misuse of the platform.",
          "Complying with applicable legal and regulatory obligations."
        ),
      ],
    },

    {
      id: "transaction-records",
      title: "Transaction Records and Conversations",
      blocks: [
        paragraph(
          "One of the key features of the Affilhomes marketplace is helping users maintain records of their property-related transactions."
        ),

        paragraph(
          "Where users communicate or submit information through our platform, relevant transaction records and conversations may be stored to support transaction tracking, follow-up services, customer assistance and dispute resolution."
        ),

        paragraph(
          "Users are responsible for ensuring that information they submit is accurate and that they have the right to share any documents or personal information belonging to other individuals."
        ),
      ],
    },

    {
      id: "sharing-information",
      title: "Sharing of Personal Information",
      blocks: [
        paragraph(
          "Affilhomes does not sell users' personal information."
        ),

        paragraph(
          "However, we may share relevant information with authorised third parties where necessary to provide our services or fulfil legitimate obligations."
        ),

        paragraph("These may include:"),

        list(
          "Property owners and real estate agents involved in a user's enquiry.",
          "Real estate companies and developers.",
          "Legal professionals providing relevant legal services.",
          "Technology and hosting service providers.",
          "Customer support and operational service providers.",
          "Government agencies or regulatory authorities where legally required."
        ),

        paragraph(
          "We only intend to share information that is reasonably necessary for the relevant purpose and subject to applicable data protection requirements."
        ),
      ],
    },

    {
      id: "data-protection",
      title: "Data Protection and Security",
      blocks: [
        paragraph(
          "We take reasonable technical and organisational measures to protect users' personal information against unauthorised access, loss, misuse, alteration or disclosure."
        ),

        paragraph(
          "Access to personal information should be restricted to authorised personnel and service providers who require it for legitimate business purposes."
        ),

        paragraph(
          "Although we take data security seriously, no internet-based platform or electronic storage system can guarantee absolute security."
        ),
      ],
    },

    {
      id: "cookies",
      title: "Cookies and Tracking Technologies",
      blocks: [
        paragraph(
          "Our website or marketplace may use cookies and similar technologies to improve user experience, remember preferences, understand platform usage and improve website performance."
        ),

        paragraph(
          "Users may manage or disable cookies through their browser settings. However, disabling certain cookies may affect some marketplace functionalities."
        ),

        paragraph(
          "Where required, we will obtain appropriate consent before using non-essential cookies or tracking technologies."
        ),
      ],
    },

    {
      id: "data-retention",
      title: "Data Retention",
      blocks: [
        paragraph(
          "Affilhomes retains personal information only for as long as reasonably necessary to fulfil the purposes for which it was collected."
        ),

        paragraph(
          "Transaction records and related information may be retained for operational, legal, security, accountability and dispute-resolution purposes."
        ),

        paragraph(
          "When personal information is no longer required and there is no lawful reason to retain it, we will take appropriate steps to delete or anonymise it."
        ),
      ],
    },

    {
      id: "privacy-rights",
      title: "Your Privacy Rights",
      blocks: [
        paragraph(
          "Subject to applicable laws, users have rights concerning their personal information, including:"
        ),

        list(
          "The right to request access to their personal information.",
          "The right to request correction of inaccurate information.",
          "The right to request deletion of personal information where legally applicable.",
          "The right to object to certain types of data processing.",
          "The right to request restriction of processing in applicable circumstances.",
          "The right to withdraw consent where processing is based on consent.",
          "The right to request a copy of their personal information in an appropriate electronic format.",
          "The right to lodge a complaint with the relevant data protection authority."
        ),

        paragraph(
          "To exercise any of these rights, please contact our support team."
        ),
      ],
    },

    {
      id: "third-party-services",
      title: "Third-Party Websites and Services",
      blocks: [
        paragraph(
          "Our marketplace may contain links to third-party websites, services or platforms operated by independent organisations."
        ),

        paragraph(
          "Affilhomes is not responsible for the privacy practices, security or content of external websites."
        ),

        paragraph(
          "We encourage users to review the privacy policies of third-party services before sharing personal information with them."
        ),
      ],
    },

    {
      id: "childrens-privacy",
      title: "Children's Privacy",
      blocks: [
        paragraph(
          "Our marketplace is intended for individuals who are legally eligible to use the services being offered."
        ),

        paragraph(
          "We do not knowingly collect personal information from children in a manner that violates applicable laws. Where we become aware of inappropriate collection, we will take appropriate steps in accordance with applicable legal requirements."
        ),
      ],
    },

    {
      id: "policy-changes",
      title: "Changes to This Privacy Policy",
      blocks: [
        paragraph(
          "Affilhomes may update this Privacy Policy from time to time to reflect changes in our services, technology, business operations or applicable laws."
        ),

        paragraph(
          "Any updates will be published on this page with a revised Last Updated date."
        ),

        paragraph(
          "Users are encouraged to review this policy periodically."
        ),
      ],
    },

    {
      id: "privacy-contact",
      title: "Contact Us About Privacy",
      blocks: [
        paragraph(
          "If you have questions, concerns or requests relating to this Privacy Policy or the handling of your personal information, please contact us."
        ),

        paragraph("Company: Affilhomes"),

        paragraph("Phone: 0707 766 555 7391"),

        paragraph("Email: [Insert official privacy or company email]"),

        paragraph("Address: [Insert registered business address]"),

        paragraph(
          "We are committed to addressing privacy concerns in accordance with applicable data protection laws."
        ),

        paragraph("Affilhomes – Your Trust, Our Commitment."),
      ],
    },
  ],
};
