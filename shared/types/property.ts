import { Company } from "./company";
import {
  MediaSection,
  PropertyCategory,
  PropertyDocumentType,
  PropertyFeature,
  PropertyType,
} from "./property.sub";
import { PopulatedUser } from "./user";

export type ListingTier = "featured" | "standard";

export type ListingPurpose = "rent" | "sale";

export type ListingDiscount = {
  /** Fixed amount off, in the listing currency. */
  amount?: number;
  /** Percentage off, 0 to 100. */
  percentage?: number;
  /** When the discounted price stops applying (ISO 8601, UTC). Required for the listing to show as a deal. */
  endsAt?: string;
};

export type PinVisibility = "private" | "public";

export type PropertyLocation = {
  address: string;
  city: string;
  state: string;
  country: string;
  coordinates?: {
    lat: number;
    lng: number;
    pin_visibility?: PinVisibility;
  };
};

export type PropertyStatus =
  | "draft"
  | "active"
  | "sold"
  | "rented"
  | "inactive";

export type PropertyImage = {
  url: string;
  alt?: string;
  section: MediaSection;
  order?: number;
};
export type PropertyDocument = {
  id?: string;
  type: PropertyDocumentType;
  title?: string;
  fileUrl: string;
  uploadedAt?: string;
  reviewStatus?: "pending" | "approved" | "rejected" | "more_info";
  reviewNote?: string;
};

export type PropertyOwnerType = "agent" | "company";

export type Property<Populated extends boolean = false> = {
  _id: string;
  slug: string;
  title: string;
  description?: string;

  category: PropertyCategory;
  type: PropertyType;
  features?: PropertyFeature[];

  ownerId: Populated extends true ? PopulatedUser : string;
  companyId?: string | null;
  /** Who holds the listing: an agent acting alone, or a company member. The AI owner is companyId when set, otherwise ownerId. */
  ownerType: PropertyOwnerType;
  company?: Company | null;

  tier: ListingTier;

  activeBoostId?: string;

  listingPurpose: ListingPurpose;
  status: PropertyStatus;

  price: number;
  currency: string | "NGN";

  negotiable?: boolean;

  discount?: ListingDiscount | null;

  location: PropertyLocation;

  bedrooms: number;
  bathrooms: number;
  area: number;

  boostEndsAt?: string | null;

  image?: string;
  gallery?: PropertyImage[];
  videoLinks?: string[];
  reviewStatus?:
    | "none"
    | "pending"
    | "approved"
    | "rejected"
    | "changes_requested";
  reviewNote?: string;
  documents?: PropertyDocument[];

  totalInquiries: number;
  totalClosedDeals: number;

  createdAt?: string;
  updatedAt?: string;
};

export type PopulatedProperty = Property<true>;

export type SavedProperty = PopulatedProperty & {
  savedAt: string;
};

export const listingPurposeLabels: Record<ListingPurpose, string> = {
  rent: "For Rent",
  sale: "For Sale",
};
