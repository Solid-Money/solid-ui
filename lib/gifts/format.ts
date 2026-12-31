import { differenceInCalendarDays, format, isToday, isYesterday } from 'date-fns';

import type { GiftCurrency, GiftValue } from './types';

export const GIFT_CURRENCY_SYMBOL: Record<GiftCurrency, string> = { USD: '$', EUR: '€' };

/** `$25.00` · `€25.00`: an amount wherever it is money that moves. Bonuses are in dollars. */
export const formatGiftMoney = (amount: number, currency: GiftCurrency = 'USD'): string =>
  `${GIFT_CURRENCY_SYMBOL[currency]}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/** `$25`, or `$25.50`: limits, chips and bonuses. */
export const formatGiftMoneyShort = (amount: number, currency: GiftCurrency = 'USD'): string =>
  Number.isInteger(amount)
    ? `${GIFT_CURRENCY_SYMBOL[currency]}${amount.toLocaleString('en-US')}`
    : formatGiftMoney(amount, currency);

/** What a gift says it holds, in the currency it was sent in. */
export const formatGiftValue = ({ amountUsd, currency, faceAmount }: GiftValue): string =>
  currency && faceAmount !== undefined
    ? formatGiftMoney(faceAmount, currency)
    : formatGiftMoney(amountUsd);

/** `Today, 14:32` · `Yesterday, 09:05` · `18 Dec`. */
export const formatGiftDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  if (isToday(date)) return `Today, ${format(date, 'HH:mm')}`;
  if (isYesterday(date)) return `Yesterday, ${format(date, 'HH:mm')}`;
  return format(date, 'd MMM');
};

/** Whole days until `iso`, at least 0. */
export const daysLeft = (iso: string, now = new Date()): number =>
  Math.max(0, differenceInCalendarDays(new Date(iso), now));

/** What a typed amount may contain: digits and up to two decimals. */
export const cleanAmountInput = (text: string): string => {
  const [whole = '', ...rest] = text
    .replace(',', '.')
    .replace(/[^\d.]/g, '')
    .split('.');
  const digits = whole.replace(/^0+(?=\d)/, '').slice(0, 5);
  return rest.length ? `${digits || '0'}.${rest.join('').slice(0, 2)}` : digits;
};
