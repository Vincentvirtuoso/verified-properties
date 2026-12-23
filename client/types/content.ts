
export interface AboutContent {
  title: string;
  introduction: string[];
  mission: string;
  vision: string;
  whatWeDo: {
    id: string;
    title: string;
    description: string;
  }[];
  coreValues: {
    id: string;
    title: string;
    description: string;
  }[];
  tagline: string;
}

export type LegalBlock =
  | {
      type: "paragraph";
      content: string;
    }
  | {
      type: "list";
      items: string[];
    }
  | {
      type: "subheading";
      content: string;
    };

export interface LegalSection {
  id: string;
  title: string;
  blocks: LegalBlock[];
}

export interface LegalDocumentContent {
  title: string;
  lastUpdated: string;
  version: string;
  introduction?: string;
  sections: LegalSection[];
}
