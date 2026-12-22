import { cleanAmountInput, daysLeft, formatGiftUsd, formatGiftUsdShort } from '@/lib/gifts/format';
import { giftAmountProblem, giftEarnsBonus, giftUnits } from '@/lib/gifts/rules';

import type { GiftConfig } from '@/lib/gifts/types';

const LIMITS = { minPacketUsd: 5, maxPacketUsd: 100, remainingTodayUsd: 60 };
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
  expect(giftAmountProblem(25, { ...LIMITS, remainingTodayUsd: 0 })).toContain('tomorrow');
});

it('sizes a gift in token units, rounding down', () => {
  expect(giftUnits(25, { decimals: 6, usdPrice: 1 })).toBe(25_000_000n);
  expect(giftUnits(19.99, { decimals: 6, usdPrice: 1 })).toBe(19_990_000n);
  // $25 of a token worth $1.10.
  expect(giftUnits(25, { decimals: 6, usdPrice: 1.1 })).toBe(22_727_272n);
  expect(giftUnits(25, { decimals: 6, usdPrice: 0 })).toBe(0n);
  expect(giftUnits(0, { decimals: 6, usdPrice: 1 })).toBe(0n);
});

it('earns the bonus only from its minimum, while bonuses are on', () => {
  expect(giftEarnsBonus(9.99, BONUS)).toBe(false);
  expect(giftEarnsBonus(10, BONUS)).toBe(true);
  expect(giftEarnsBonus(10, { ...BONUS, enabled: false })).toBe(false);
});

it('formats amounts and what is typed', () => {
  expect(formatGiftUsd(1234.5)).toBe('$1,234.50');
  expect(formatGiftUsdShort(25)).toBe('$25');
  expect(formatGiftUsdShort(25.5)).toBe('$25.50');
  expect(cleanAmountInput('12,345')).toBe('12.34');
  expect(cleanAmountInput('.5')).toBe('0.5');
  expect(cleanAmountInput('$007')).toBe('7');
});

it('never counts days below zero', () => {
  const now = new Date('2026-12-25T12:00:00');
  expect(daysLeft('2027-01-24T12:00:00', now)).toBe(30);
  expect(daysLeft('2026-12-01T12:00:00', now)).toBe(0);
});
