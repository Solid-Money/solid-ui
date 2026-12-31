import { format, isSameYear } from 'date-fns';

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
 * A cardholder's per-purchase limit, ready to be said: how much of each
 * purchase earns, and — while it does not reach them yet — from when.
 */
export interface PurchaseLimitNotice {
  /** "$500". */
  amountLabel: string;
  /** "Dec 20" ("Jan 5, 2028" in another year), only while it has not started for them. */
  startsLabel?: string;
}

/**
 * The limit as the app says it, or undefined for a cardholder it will not
 * reach (and on older backends). A start already passed — a rewards response
 * cached across it — reads as started.
 */
export const resolvePurchaseLimit = (
  limit: RewardsCashbackPurchaseLimit | undefined,
  now: Date = new Date(),
): PurchaseLimitNotice | undefined => {
  if (!limit || !Number.isFinite(limit.amount) || limit.amount <= 0) return undefined;
  const amountLabel = formatPurchaseLimitAmount(limit);
  const startsAt = limit.startsAt ? new Date(limit.startsAt) : null;
  if (!startsAt || Number.isNaN(startsAt.getTime()) || startsAt <= now) return { amountLabel };
  return {
    amountLabel,
    startsLabel: format(startsAt, isSameYear(startsAt, now) ? 'MMM d' : 'MMM d, yyyy'),
  };
};

/**
 * A full sentence: "Cashback is earned on the first $500 of each purchase." or,
 * ahead of it, "From Dec 20, cashback is earned on the first $500 of each purchase."
 */
export const purchaseLimitSentence = ({ amountLabel, startsLabel }: PurchaseLimitNotice): string =>
  startsLabel
    ? `From ${startsLabel}, cashback is earned on the first ${amountLabel} of each purchase.`
    : `Cashback is earned on the first ${amountLabel} of each purchase.`;

/**
 * A short line where "On every purchase" would go: "On the first $500 of each
 * purchase", or, ahead of it, "From Dec 20: first $500 of each purchase".
 */
export const purchaseLimitShort = ({ amountLabel, startsLabel }: PurchaseLimitNotice): string =>
  startsLabel
    ? `From ${startsLabel}: first ${amountLabel} of each purchase`
    : `On the first ${amountLabel} of each purchase`;

/**
 * Lower-case, to follow a rate: "on the first $500 of each purchase", or,
 * ahead of it, "on the first $500 of each purchase from Dec 20".
 */
export const purchaseLimitPhrase = ({ amountLabel, startsLabel }: PurchaseLimitNotice): string =>
  `on the first ${amountLabel} of each purchase${startsLabel ? ` from ${startsLabel}` : ''}`;
