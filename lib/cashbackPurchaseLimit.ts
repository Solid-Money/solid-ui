import { formatCardCurrency } from '@/lib/utils/cardCurrency';

import type { Cashback, RewardsCashbackPurchaseLimit } from '@/lib/types';

/** A purchase a per-purchase limit cut: what it cost, and the part that earned. */
export interface LimitedPurchase {
  /** The whole purchase, in the row's currency. */
  purchase: number;
  /** The part that earned cashback, in the row's currency. */
  eligible: number;
}

const parseAmount = (value: string | undefined): number => Math.abs(parseFloat(value ?? ''));

/**
 * The purchase and the part of it that earned cashback, when a per-purchase
 * limit cut it; null when the whole purchase earned, or the row cannot say.
 *
 * A refund that reached into the earning part can leave the two equal: then
 * nothing was cut any more, and the row reads as a whole purchase.
 */
export const limitedPurchaseOf = (cashback: Cashback | undefined): LimitedPurchase | null => {
  if (!cashback?.cashbackEligibleAmount) return null;
  const eligible = parseAmount(cashback.cashbackEligibleAmount);
  const purchase = parseAmount(cashback.fiatAmount);
  if (!Number.isFinite(eligible) || !Number.isFinite(purchase)) return null;
  if (eligible <= 0 || eligible >= purchase - 0.005) return null;
  return { purchase, eligible };
};

/**
 * The rate the earning part earned, from the row's stored rate, which is
 * scaled to the whole purchase: 0.75% on a $2,000 purchase is 3% on its first
 * $500. In the units it is given in.
 */
export const earningRateOf = (storedRate: number, limited: LimitedPurchase | null): number =>
  limited ? (storedRate * limited.purchase) / limited.eligible : storedRate;

/** "$500" / "€500", whole amounts without cents. */
export const formatPurchaseLimitAmount = (limit: RewardsCashbackPurchaseLimit): string =>
  formatCardCurrency(limit.amount, limit.currency, { trimWhole: true });

/**
 * "On the first $500 of each purchase", for a cardholder whose purchases are
 * limited; undefined for anyone else (and on older backends).
 */
export const describePurchaseLimit = (
  limit: RewardsCashbackPurchaseLimit | undefined,
): string | undefined => {
  if (!limit || !Number.isFinite(limit.amount) || limit.amount <= 0) return undefined;
  return `On the first ${formatPurchaseLimitAmount(limit)} of each purchase`;
};
