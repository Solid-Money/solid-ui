import {
  cleanAmountInput,
  daysLeft,
  formatGiftMoney,
  formatGiftMoneyShort,
  formatGiftValue,
} from '@/lib/gifts/format';
import {
  giftAmountProblem,
  giftAmountUsd,
  giftEarnsBonus,
  giftLimits,
  giftTokenAmount,
  giftUnits,
  giftWorth,
} from '@/lib/gifts/rules';

import type { GiftConfig } from '@/lib/gifts/types';

const CONFIG = { minPacketUsd: 5, maxPacketUsd: 100, remainingTodayUsd: 60 };
const USDC = { currency: 'USD', price: 1, usdPrice: 1 } as const;
/** €1.01 a share, at $1.17 to the euro. */
const SO_EUR = { currency: 'EUR', price: 1.01, usdPrice: 1.1817 } as const;
const LIMITS = giftLimits(CONFIG, USDC);
const BONUS: GiftConfig['bonus'] = {
  enabled: true,
  paidTo: 'both',
  bonusUsd: 5,
  senderBonusUsd: 5,
  minPacketUsd: 10,
  purchaseWindowDays: 30,
};

it('says which limit an amount breaks', () => {
  expect(giftAmountProblem(4.99, LIMITS)).toContain('$5');
  expect(giftAmountProblem(5, LIMITS)).toBeNull();
  expect(giftAmountProblem(60, LIMITS)).toBeNull();
  expect(giftAmountProblem(61, LIMITS)).toContain('$60');
  expect(giftAmountProblem(101, LIMITS)).toContain('$100');
  expect(giftAmountProblem(25, { ...LIMITS, left: 0 })).toContain('tomorrow');
});

it('holds a euro gift to the dollar limits, in whole euros', () => {
  const limits = giftLimits(CONFIG, SO_EUR);
  expect(limits).toEqual({ currency: 'EUR', min: 5, max: 85, left: 51 });
  expect(giftAmountProblem(86, limits)).toContain('€85');
  expect(giftAmountProblem(52, limits)).toContain('€51');
  // The most it lets through is still within the dollar limit.
  expect(giftAmountUsd(limits.max, SO_EUR)).toBeLessThanOrEqual(CONFIG.maxPacketUsd);
  expect(giftAmountUsd(limits.min, SO_EUR)).toBeGreaterThanOrEqual(CONFIG.minPacketUsd);
  expect(giftAmountUsd(25, SO_EUR)).toBe(29.25);
  expect(giftAmountUsd(25, USDC)).toBe(25);
});

it('sizes a gift in token units, rounding down', () => {
  expect(giftUnits(25, { decimals: 6, price: 1 })).toBe(25_000_000n);
  expect(giftUnits(19.99, { decimals: 6, price: 1 })).toBe(19_990_000n);
  // $25 of a token worth $1.10.
  expect(giftUnits(25, { decimals: 6, price: 1.1 })).toBe(22_727_272n);
  expect(giftUnits(25, { decimals: 6, price: 0 })).toBe(0n);
  expect(giftUnits(0, { decimals: 6, price: 1 })).toBe(0n);
});

it('shows amounts without rounding them up', () => {
  const soUsd = { decimals: 6, price: 1.0657, symbol: 'soUSD' as const };
  // $25 at $1.0657 is 23.458759 soUSD.
  expect(giftTokenAmount(giftUnits(25, soUsd), soUsd)).toBe('23.45 soUSD');
  expect(giftTokenAmount(5_000_000n, soUsd)).toBe('5.00 soUSD');
  expect(giftTokenAmount(500_000n, soUsd)).toBe('0.50 soUSD');
  expect(giftWorth(4_999_999n, { decimals: 6, price: 1 })).toBe(4.99);
  expect(giftWorth(25_000_000n, { decimals: 6, price: 1 })).toBe(25);
});

it('earns the bonus only from its minimum, while bonuses are on', () => {
  expect(giftEarnsBonus(9.99, BONUS)).toBe(false);
  expect(giftEarnsBonus(10, BONUS)).toBe(true);
  expect(giftEarnsBonus(10, { ...BONUS, enabled: false })).toBe(false);
});

it('formats amounts and what is typed', () => {
  expect(formatGiftMoney(1234.5)).toBe('$1,234.50');
  expect(formatGiftMoney(1234.5, 'EUR')).toBe('€1,234.50');
  expect(formatGiftMoneyShort(25)).toBe('$25');
  expect(formatGiftMoneyShort(25, 'EUR')).toBe('€25');
  expect(formatGiftMoneyShort(25.5)).toBe('$25.50');
  expect(cleanAmountInput('12,345')).toBe('12.34');
  expect(cleanAmountInput('.5')).toBe('0.5');
  expect(cleanAmountInput('$007')).toBe('7');
});

it('shows a gift in the currency it was sent in', () => {
  expect(formatGiftValue({ amountUsd: 29.25, currency: 'EUR', faceAmount: 25 })).toBe('€25.00');
  // From a backend that doesn't say: every gift was in dollars.
  expect(formatGiftValue({ amountUsd: 25 })).toBe('$25.00');
});

it('never counts days below zero', () => {
  const now = new Date('2026-12-25T12:00:00');
  expect(daysLeft('2027-01-24T12:00:00', now)).toBe(30);
  expect(daysLeft('2026-12-01T12:00:00', now)).toBe(0);
});
