import React from 'react';

import Transaction from '@/components/Transaction';
import { TransactionStatus, TransactionType } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/** A day of AI API usage in the activity list: credits are dollars, not USDC. */

jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('@/assets/images/trash', () => 'Trash');
jest.mock('@/components/Activity/ActivityStatusPill', () => 'Pill');
jest.mock('@/components/Activity/ActivityTokenIcon', () => ({
  __esModule: true,
  default: 'TokenIcon',
  getActivityBadge: jest.fn(),
}));
jest.mock('@/components/ResponsiveDialog', () => 'Dialog');
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/hooks/useContactNames', () => ({ useContactNames: () => ({}) }));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isScreenMedium: false }) }));
jest.mock('@/hooks/useDirectDepositSession', () => ({ useDirectDepositSession: () => ({}) }));
jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => path }));
jest.mock('@/lib/btcAmount', () => ({ formatBtcRowAmount: jest.fn() }));
jest.mock('@/lib/getTokenIcon', () => ({
  __esModule: true,
  default: ({ tokenSymbol }: any) => ({ type: 'image', source: tokenSymbol }),
}));
jest.mock('@/lib/soBtc', () => ({ BTC_DISPLAY_DECIMALS: 6 }));
jest.mock('@/constants/transaction', () => ({
  getTransactionCategory: () => 'AI API',
  TRANSACTION_DETAILS: { ai_api_charge: { sign: '-', category: 'AI API' } },
}));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
  formatNumber: (value: number) => value.toFixed(2),
}));
jest.mock('@/lib/utils/transferPresentation', () => ({
  getTransferCategory: () => undefined,
  getTransferTitle: ({ title }: any) => title,
}));

const row = (paidWith?: ('wallet' | 'credits')[]) => (
  <Transaction
    title="AI API"
    amount="2"
    symbol="USDC"
    status={TransactionStatus.SUCCESS}
    type={TransactionType.AI_API_CHARGE}
    metadata={{ charges: paidWith?.map(value => ({ paidWith: value })) }}
  />
);
const render = (element: React.ReactElement) => {
  let tree: any;
  act(() => {
    tree = create(element);
  });
  return tree;
};
const amount = (tree: any) =>
  tree.root
    .findAllByType('Text')
    .map((node: any) => [node.props.children].flat().join(''))
    .find((line: string) => line.includes('2.00'));
const icon = (tree: any) => tree.root.findByType('TokenIcon').props.tokenIcon;

it('shows dollars and no USDC logo once credits paid, with no hash on the row', () => {
  for (const paidWith of [['credits'], ['wallet', 'credits']] as ('wallet' | 'credits')[][]) {
    const tree = render(row(paidWith));
    expect(amount(tree)).toBe('-2.00 USD');
    expect(icon(tree).type).toBe('component');
  }
});

it('keeps USDC for the Wallet, earlier rows included', () => {
  for (const paidWith of [['wallet'], undefined] as ('wallet' | 'credits')[][]) {
    const tree = render(row(paidWith));
    expect(amount(tree)).toBe('-2.00 USDC');
    expect(icon(tree)).toEqual({ type: 'image', source: 'USDC' });
  }
});

it('redraws when only what paid for the day changes', () => {
  const tree = render(row(['wallet']));
  act(() => tree.update(row(['credits'])));
  expect(amount(tree)).toBe('-2.00 USD');
});
