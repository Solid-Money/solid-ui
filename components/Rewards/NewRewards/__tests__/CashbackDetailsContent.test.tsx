import React from 'react';

import CashbackDetailsContent from '@/components/Rewards/NewRewards/CashbackDetailsContent';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
  formatNumber: (value: number) => String(value),
}));
jest.mock('@/constants/vaults', () => ({ EUR_VAULT: { vaultName: 'Euro Savings' } }));
jest.mock('@/components/Rewards/NewRewards/RewardsDiamondIcon', () => () => null);
jest.mock('@/components/Rewards/NewRewards/CashbackBandsProgress', () => () => null);

const base = {
  cashbackRate: 3,
  currency: 'USD' as const,
  monthlyCashbackLabel: '$12.00',
  monthlyCapLabel: '$100',
  allTimeCashbackLabel: '$40.00',
  onGetMoreCashback: () => undefined,
  animationSession: 0,
};

const textOf = (element: React.ReactElement) => {
  let renderer: any;
  act(() => {
    renderer = create(element);
  });
  return JSON.stringify(renderer.toJSON());
};

describe('CashbackDetailsContent and the per-purchase limit', () => {
  it('says under the rate that it applies to the first part of each purchase', () => {
    const text = textOf(
      <CashbackDetailsContent {...base} purchaseLimit={{ amountLabel: '$500' }} />,
    );
    expect(text).toContain('"Your cashback rate"');
    expect(text).toContain('Cashback is earned on the first $500 of each purchase.');
  });

  it('says it on the bands view too', () => {
    const text = textOf(
      <CashbackDetailsContent
        {...base}
        bands={{ limitLabel: '$1,000' } as never}
        purchaseLimit={{ amountLabel: '€500' }}
      />,
    );
    expect(text).toContain('Cashback is earned on the first €500 of each purchase.');
  });

  it('says it ahead of the date it starts', () => {
    const text = textOf(
      <CashbackDetailsContent
        {...base}
        purchaseLimit={{ amountLabel: '$500', startsLabel: 'Dec 20' }}
      />,
    );
    expect(text).toContain('From Dec 20, cashback is earned on the first $500 of each purchase.');
  });

  it('says nothing for a cardholder who is not limited', () => {
    const text = textOf(<CashbackDetailsContent {...base} />);
    expect(text).not.toContain('of each purchase');
  });
});

describe('CashbackDetailsContent and the lifetime row', () => {
  it('shows lifetime cashback without a note when the figure is complete', () => {
    const text = textOf(<CashbackDetailsContent {...base} />);
    expect(text).toContain('"Lifetime cashback"');
    expect(text).toContain('"$40.00"');
    expect(text).not.toContain('may not show here yet');
  });

  it('shows it on the bands view too, with the same note', () => {
    const bands = { limitLabel: '$1,000' } as never;
    const complete = textOf(<CashbackDetailsContent {...base} bands={bands} />);
    expect(complete).toContain('"Lifetime cashback"');
    expect(complete).toContain('"$40.00"');
    expect(complete).not.toContain('may not show here yet');

    const partial = textOf(
      <CashbackDetailsContent {...base} bands={bands} lifetimeCashbackIsPartial />,
    );
    expect(partial).toContain('Some recent cashback may not show here yet.');
  });

  it("notes that recent cashback may be missing from the app's own fallback", () => {
    const text = textOf(<CashbackDetailsContent {...base} lifetimeCashbackIsPartial />);
    expect(text).toContain('"Lifetime cashback"');
    expect(text).toContain('Some recent cashback may not show here yet.');
  });
});
