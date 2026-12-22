import { differenceInCalendarDays, format, isToday, isYesterday } from 'date-fns';

/** `$25.00`: a gift's amount wherever it is money that moves. */
export const formatGiftUsd = (usd: number): string =>
  `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** `$25`, or `$25.50`: limits, chips and bonuses. */
export const formatGiftUsdShort = (usd: number): string =>
  Number.isInteger(usd) ? `$${usd.toLocaleString('en-US')}` : formatGiftUsd(usd);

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
