import {
  earningRateOf,
  formatPurchaseLimitAmount,
  limitedPurchaseOf,
  purchaseLimitPhrase,
  purchaseLimitSentence,
  purchaseLimitShort,
  resolvePurchaseLimit,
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

describe('resolvePurchaseLimit', () => {
  // Local midday on the intended day: the label is the cardholder's local
  // date, so the fixtures are built in the test machine's own time zone.
  const localNoon = (year: number, month: number, day: number) =>
    new Date(year, month - 1, day, 12).toISOString();
  const now = new Date(localNoon(2026, 12, 9));

  it('names the limit in the cardholder’s currency once it reaches them', () => {
    expect(resolvePurchaseLimit({ amount: 500, currency: 'USD' }, now)).toEqual({
      amountLabel: '$500',
    });
    expect(resolvePurchaseLimit({ amount: 750, currency: 'EUR' }, now)).toEqual({
      amountLabel: '€750',
    });
    expect(formatPurchaseLimitAmount({ amount: 499.5, currency: 'USD' })).toBe('$499.50');
  });

  it('says from when, while it has not reached them yet', () => {
    expect(
      resolvePurchaseLimit(
        { amount: 500, currency: 'USD', startsAt: localNoon(2026, 12, 20) },
        now,
      ),
    ).toEqual({ amountLabel: '$500', startsLabel: 'Dec 20' });
    expect(
      resolvePurchaseLimit({ amount: 500, currency: 'USD', startsAt: localNoon(2027, 1, 5) }, now),
    ).toEqual({ amountLabel: '$500', startsLabel: 'Jan 5, 2027' });
  });

  it('reads a start already passed, or one it cannot read, as started', () => {
    expect(
      resolvePurchaseLimit({ amount: 500, currency: 'USD', startsAt: localNoon(2026, 12, 1) }, now),
    ).toEqual({ amountLabel: '$500' });
    expect(resolvePurchaseLimit({ amount: 500, currency: 'USD', startsAt: 'soon' }, now)).toEqual({
      amountLabel: '$500',
    });
  });

  it('says nothing for a cardholder it will not reach', () => {
    expect(resolvePurchaseLimit(undefined, now)).toBeUndefined();
    expect(resolvePurchaseLimit({ amount: 0, currency: 'USD' }, now)).toBeUndefined();
    expect(resolvePurchaseLimit({ amount: Number.NaN, currency: 'USD' }, now)).toBeUndefined();
  });
});

describe('the limit’s copy', () => {
  const now = { amountLabel: '$500' };
  const ahead = { amountLabel: '$500', startsLabel: 'Dec 20' };

  it('says it as a sentence', () => {
    expect(purchaseLimitSentence(now)).toBe(
      'Cashback is earned on the first $500 of each purchase.',
    );
    expect(purchaseLimitSentence(ahead)).toBe(
      'From Dec 20, cashback is earned on the first $500 of each purchase.',
    );
  });

  it('says it where "On every purchase" would go', () => {
    expect(purchaseLimitShort(now)).toBe('On the first $500 of each purchase');
    expect(purchaseLimitShort(ahead)).toBe('From Dec 20: first $500 of each purchase');
  });

  it('says it after a rate', () => {
    expect(purchaseLimitPhrase(now)).toBe('on the first $500 of each purchase');
    expect(purchaseLimitPhrase(ahead)).toBe('on the first $500 of each purchase from Dec 20');
  });
});
