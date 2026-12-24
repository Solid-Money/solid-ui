import {
  daysLeft,
  formatGiftDate,
  formatGiftMoney,
  formatGiftMoneyShort,
} from '@/lib/gifts/format';

import type { GiftConfig, SentGift } from '@/lib/gifts/types';

/** What a new friend's first card purchase earns, said to the sender. Null when nothing. */
export const senderBonusLine = (bonus: GiftConfig['bonus'], withWindow: boolean): string | null => {
  if (!bonus.enabled || bonus.bonusUsd <= 0) return null;
  const when = withWindow
    ? `after their first card purchase within ${bonus.purchaseWindowDays} days.`
    : 'after their first card purchase.';
  return bonus.paidTo === 'both' && bonus.senderBonusUsd === bonus.bonusUsd
    ? `you both get ${formatGiftMoneyShort(bonus.bonusUsd)} in FUSE ${when}`
    : bonus.paidTo === 'both' && bonus.senderBonusUsd > 0
      ? `they get ${formatGiftMoneyShort(bonus.bonusUsd)} and you get ${formatGiftMoneyShort(bonus.senderBonusUsd)} in FUSE ${when}`
      : `they get ${formatGiftMoneyShort(bonus.bonusUsd)} in FUSE ${when}`;
};

/** The Send tile's chip and the banner's second line: "$5 each", or what the friend gets. */
export const bonusTeaser = (
  bonus: GiftConfig['bonus'],
): { amount: string; isBoth: boolean } | null => {
  if (!bonus.enabled || bonus.bonusUsd <= 0) return null;
  return {
    amount: formatGiftMoneyShort(bonus.bonusUsd),
    isBoth: bonus.paidTo === 'both' && bonus.senderBonusUsd === bonus.bonusUsd,
  };
};

const plural = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`;

export type GiftRowCopy = {
  chip: { label: string; tone: 'green' | 'yellow' | 'neutral' };
  /** Under the amount: when, and what it says. */
  detail: string;
  note?: { text: string; isGood: boolean };
};

/** One sent gift, in the words of "Your gifts". */
export const giftRowCopy = (gift: SentGift, now = new Date()): GiftRowCopy => {
  const said = gift.message ? ` · “${gift.message}”` : '';
  if (gift.status === 'active') {
    return {
      chip: { label: 'Waiting', tone: 'yellow' },
      detail: `${formatGiftDate(gift.createdAt)}${said}`,
    };
  }
  if (gift.status === 'reclaimed') {
    return {
      chip: { label: 'Taken back', tone: 'neutral' },
      detail: `${formatGiftDate(gift.reclaimedAt ?? gift.createdAt)} · Back in your wallet`,
    };
  }

  const row: GiftRowCopy = {
    chip: { label: 'Opened', tone: 'green' },
    detail: `${formatGiftDate(gift.claimedAt ?? gift.createdAt)}${said}`,
  };
  const bonus = gift.senderBonus;
  if (bonus?.status === 'paid') {
    row.note = { text: `+${formatGiftMoney(bonus.bonusUsd)} in FUSE paid`, isGood: true };
  } else if (bonus?.status === 'credited') {
    row.note = {
      text: `Your ${formatGiftMoneyShort(bonus.bonusUsd)} comes after their first card purchase. ${plural(daysLeft(bonus.expiresAt, now))} left.`,
      isGood: false,
    };
  } else if (bonus?.status === 'expired') {
    row.note = { text: 'No bonus: they didn’t use a card in time.', isGood: false };
  } else if (bonus) {
    // Earned, and being paid (or with us to sort out if a payment failed).
    row.note = {
      text: `Your ${formatGiftMoneyShort(bonus.bonusUsd)} in FUSE is on its way.`,
      isGood: true,
    };
  } else if (gift.bonusRefusal === 'existing_user') {
    row.note = { text: 'No bonus: they already had a Solid account.', isGood: false };
  }
  return row;
};
