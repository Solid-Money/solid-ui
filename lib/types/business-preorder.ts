/**
 * The Solid Business pre-order, as `/accounts/v1/business-preorders` serves it.
 * Paying it goes through the onboarding fee endpoints, product
 * `business_preorder`.
 */

/** What the pre-order costs and when business accounts open. Public. */
export interface BusinessPreorderOffer {
  /** Whether pre-orders are open to everyone. */
  enabled: boolean;
  priceUsd: number;
  /** Shown struck through when it is above the price. */
  regularPriceUsd: number;
  /** Whole percent off the regular price; 0 shows no discount. */
  discountPercent: number;
  /** When business accounts open, e.g. "Q1 2027". */
  launchLabel: string;
  /** The last day a pre-order can be refunded, YYYY-MM-DD. */
  refundDeadline: string;
}

export type BusinessPreorderStatus = 'paid' | 'details_submitted' | 'refunded';

export interface BusinessPreorderCompany {
  name?: string;
  countryCode?: string;
  registrationNumber?: string;
  website?: string;
  contactName?: string;
  contactEmail?: string;
  monthlyVolume?: string;
  useCase?: string;
}

export interface BusinessPreorder {
  status: BusinessPreorderStatus;
  paidUsd: string;
  paidAt: string;
  company: BusinessPreorderCompany;
  detailsSubmittedAt?: string;
  refundedAt?: string;
}

export interface MyBusinessPreorder {
  offer: BusinessPreorderOffer & {
    /** Whether this user can pre-order: open to everyone, or a tester. */
    available: boolean;
  };
  /** The choices for "Expected monthly volume". */
  monthlyVolumeOptions: string[];
  preorder: BusinessPreorder | null;
}

export interface SaveBusinessPreorderDetails extends BusinessPreorderCompany {
  /** True sends the details; false saves a draft. */
  submit?: boolean;
}
