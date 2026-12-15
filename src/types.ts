export type UserRole = 'buyer' | 'seller' | 'admin';

export interface UserAccount {
  id: number;
  uid: string;
  email: string;
  phone: string;
  fullName: string;
  role: UserRole;
  city: string;
  verifiedAccount: boolean;
  isSuspended: boolean;
  createdAt: string;
}

export interface DocumentMetadata {
  id: number;
  propertyId: number;
  documentType: string;
  fileName: string;
  mimeType?: string;
  reviewStatus: 'pending' | 'verified' | 'rejected';
  reviewRemarks: string;
  createdAt: string;
}

export interface PropertyListing {
  id: number;
  sellerId: number;
  title: string;
  description: string;
  category: string;
  state: string;
  district: string;
  city: string;
  village: string;
  address: string;
  lat: number;
  lng: number;
  areaValue: number;
  areaUnit: 'Acres' | 'Bigha' | 'Sq. Yards';
  areaAcresNormalized: number;
  expectedPriceInr: number;
  pricePerAcreInr: number;
  roadConnectivity: string;
  waterAvailability: string;
  electricityAvailability: string;
  usageDetails: string;
  images: string[];
  videos: string[];
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  contactWhatsapp: string;
  listingStatus: 'pending_review' | 'approved' | 'rejected' | 'removed';
  verificationStatus: 'unverified' | 'documents_submitted' | 'verified';
  verificationNote: string;
  featured: boolean;
  viewsCount: number;
  createdAt: string;
  seller: {
    id: number;
    fullName: string;
    city?: string;
    verifiedAccount?: boolean;
    joinedAt?: string;
  };
  documentsSummary?: DocumentMetadata[];
  documents?: DocumentMetadata[];
  isFavorite?: boolean;
}

export interface EnquiryItem {
  id: number;
  propertyId: number;
  propertyTitle?: string;
  propertyLocation?: string;
  buyerName: string;
  buyerPhone: string;
  buyerEmail: string;
  message: string;
  status: 'new' | 'contacted' | 'site_visit_scheduled' | 'closed';
  createdAt: string;
}

export interface ReportItem {
  id: number;
  propertyId: number;
  propertyTitle?: string;
  reporterEmail: string;
  reason: string;
  details: string;
  status: 'open' | 'investigating' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface ActivityLogItem {
  id: number;
  actorName: string;
  action: string;
  targetType: string;
  targetId: number | null;
  summary: string;
  createdAt: string;
}

export interface SearchFilterState {
  q: string;
  category: string;
  state: string;
  minPrice: string;
  maxPrice: string;
  minArea: string;
  verification: string;
  sort: string;
}

export const LAND_CATEGORIES = [
  'All',
  'Agricultural',
  'Residential Plot',
  'Commercial',
  'Farmhouse',
  'Orchard & Estate',
] as const;

export const POPULAR_INDIAN_STATES = [
  'All',
  'Punjab',
  'Maharashtra',
  'Karnataka',
  'Himachal Pradesh',
  'Telangana',
  'Rajasthan',
  'Tamil Nadu',
  'Gujarat',
  'Uttarakhand',
] as const;

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '₹0';
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatAreaConversions(acres: number): {
  acres: string;
  bigha: string;
  sqYards: string;
} {
  return {
    acres: acres.toFixed(2),
    bigha: (acres / 0.619).toFixed(2),
    sqYards: Math.round(acres * 4840).toLocaleString('en-IN'),
  };
}

export function getVerificationCopy(status: PropertyListing['verificationStatus']): {
  label: string;
  description: string;
  tone: 'verified' | 'pending' | 'unverified';
} {
  if (status === 'verified') {
    return {
      label: 'Document Checked',
      description:
        'Seller-uploaded title/land extract reviewed by LandHub verification desk. Independent legal verification is still mandatory prior to purchase.',
      tone: 'verified',
    };
  }
  if (status === 'documents_submitted') {
    return {
      label: 'Documents Under Review',
      description:
        'Ownership documents have been submitted by the seller and are currently awaiting verification.',
      tone: 'pending',
    };
  }
  return {
    label: 'Unverified Listing',
    description:
      'No ownership or title documents have been verified for this listing. Exercise full caution and verify records independently.',
    tone: 'unverified',
  };
}
