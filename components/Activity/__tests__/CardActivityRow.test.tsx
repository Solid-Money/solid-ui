import React from 'react';

import CardActivityRow from '@/components/Activity/CardActivityRow';
import { CardTransaction, CardTransactionCategory } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('@/components/Card/NewCardDetails/icons', () => ({ CashbackDiamondIcon: () => null }));
jest.mock('@/components/Activity/CardActivityIcon', () => () => null);
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isScreenMedium: false }) }));

/** A purchase as the backend stores a Rain card's: dollars, positive, settled. */
const rainPurchase = (overrides: Partial<CardTransaction> = {}): CardTransaction =>
  ({
    id: 'rain-tx-1',
    card_account_id: 'card-1',
    customer_id: '1188d359-10c9-4376-adc4-01e8d961b906',
    category: CardTransactionCategory.PURCHASE,
    amount: '23.06',
    currency: 'usd',
    status: 'settled',
    description: '',
    merchant_name: 'CINTURA ORI TVM',
    posted_at: '2026-09-27T19:41:29.881Z',
    authorized_at: '2026-09-26T07:46:42.006Z',
    related_transaction_ids: [],
    ...overrides,
  }) as CardTransaction;

const texts = (transaction: CardTransaction): string[] => {
  let tree: { root: { findAll: (predicate: (node: any) => boolean) => any[] } } | undefined;
  act(() => {
    tree = create(<CardActivityRow transaction={transaction} />);
  });
  return tree!.root
    .findAll(node => node.type === 'Text')
    .map(node => [node.props.children].flat().join(''));
};

describe('CardActivityRow — a purchase on the previous card', () => {
  it('says it was made on the previous card', () => {
    expect(texts(rainPurchase({ previous_card: true }))).toContain('Previous card');
  });

  it('says nothing of the kind for a purchase on the current card', () => {
    expect(texts(rainPurchase())).not.toContain('Previous card');
  });

  it('still shows the merchant and the dollar amount', () => {
    const shown = texts(rainPurchase({ previous_card: true }));
    expect(shown).toContain('CINTURA ORI TVM');
    expect(shown.some(text => text.includes('$23.06'))).toBe(true);
  });
});
