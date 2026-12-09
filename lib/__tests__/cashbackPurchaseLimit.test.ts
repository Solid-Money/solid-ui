import {
  describePurchaseLimit,
  earningRateOf,
  formatPurchaseLimitAmount,
  limitedPurchaseOf,
} from '@/lib/cashbackPurchaseLimit';
import { type Cashback, CashbackStatus } from '@/lib/types';

const row = (overrides: Partial<Cashback> = {}): Cashback =>
  ({
    _id: 'cb',
    transactionId: 'tx',
    status: CashbackStatus.Escrowed,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  }) as Cashback;

describe('limitedPurchaseOf', () => {
  it('reads the purchase and the part of it that earned', () => {
    expect(
      limitedPurchaseOf(row({ fiatAmount: '2000.00', cashbackEligibleAmount: '500.00' })),
    ).toEqual({ purchase: 2000, eligible: 500 });
  });

  it('reads a refund row by its size, whatever its sign', () => {
    expect(
      limitedPurchaseOf(row({ fiatAmount: '-1200.00', cashbackEligibleAmount: '500.00' })),
    ).toEqual({ purchase: 1200, eligible: 500 });
  });

  it('is null when the whole purchase earned, or the row cannot say', () => {
    expect(limitedPurchaseOf(undefined)).toBeNull();
    expect(limitedPurchaseOf(row({ fiatAmount: '300.00' }))).toBeNull();
    // A refund that reached into the earning part: nothing is cut any more.
    expect(
      limitedPurchaseOf(row({ fiatAmount: '400.00', cashbackEligibleAmount: '400.00' })),
    ).toBeNull();
    expect(limitedPurchaseOf(row({ cashbackEligibleAmount: '500.00' }))).toBeNull();
    expect(
      limitedPurchaseOf(row({ fiatAmount: '2000.00', cashbackEligibleAmount: 'n/a' })),
    ).toBeNull();
    expect(
      limitedPurchaseOf(row({ fiatAmount: '2000.00', cashbackEligibleAmount: '0' })),
    ).toBeNull();
  });
});

describe('earningRateOf', () => {
  it('turns the rate stored on the whole purchase back into the earning rate', () => {
    // 3% on the first $500 of $2,000 is stored as 0.75%.
    expect(earningRateOf(0.75, { purchase: 2000, eligible: 500 })).toBeCloseTo(3, 10);
  });

  it('leaves a whole purchase’s rate as stored', () => {
    expect(earningRateOf(3, null)).toBe(3);
  });
});

describe('describePurchaseLimit', () => {
  it('names the limit in the cardholder’s currency', () => {
    expect(describePurchaseLimit({ amount: 500, currency: 'USD' })).toBe(
      'On the first $500 of each purchase',
    );
    expect(describePurchaseLimit({ amount: 750, currency: 'EUR' })).toBe(
      'On the first €750 of each purchase',
    );
    expect(formatPurchaseLimitAmount({ amount: 499.5, currency: 'USD' })).toBe('$499.50');
  });

  it('says nothing for a cardholder who is not limited', () => {
    expect(describePurchaseLimit(undefined)).toBeUndefined();
    expect(describePurchaseLimit({ amount: 0, currency: 'USD' })).toBeUndefined();
    expect(describePurchaseLimit({ amount: Number.NaN, currency: 'USD' })).toBeUndefined();
  });
});
