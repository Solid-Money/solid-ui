import { TransactionType } from '@/lib/types';

import type { AiApiChargeMetadata } from '@/lib/types/ai-api';

/** What a day of AI API usage was paid from; `both` when the user switched within the day. */
export type AiApiPaidWith = 'wallet' | 'credits' | 'both';

/**
 * Read from the day's charges. One without `paidWith`, or a row without its
 * charges, is from before credits existed: the Wallet paid.
 */
export const aiApiPaidWith = (metadata: unknown): AiApiPaidWith => {
  const charges = (metadata as AiApiChargeMetadata | null | undefined)?.charges ?? [];
  const credits = charges.filter(charge => charge.paidWith === 'credits').length;
  if (credits === 0) return 'wallet';
  return credits === charges.length ? 'credits' : 'both';
};

/** Whether an activity is a day of AI API usage that credits paid for, in full or in part. */
export const isPaidWithAiApiCredits = (activity: {
  type: TransactionType;
  metadata?: unknown;
}): boolean =>
  activity.type === TransactionType.AI_API_CHARGE && aiApiPaidWith(activity.metadata) !== 'wallet';

/**
 * The symbol an activity's amount is shown in. The backend sends USDC for every
 * day of AI API usage, but credits are dollars: no USDC moved for them.
 */
export const activityAmountSymbol = (activity: {
  type: TransactionType;
  symbol?: string;
  metadata?: unknown;
}): string | undefined => (isPaidWithAiApiCredits(activity) ? 'USD' : activity.symbol);
