import React from 'react';

import WithdrawingRow, {
  WITHDRAWING_SUBTITLE,
  WITHDRAWING_SUBTITLE_BTC,
  WITHDRAWING_SUBTITLE_ETH,
  withdrawingIcon,
  withdrawingSubtitle,
} from '@/components/Assets/WithdrawingRow';

import type { PendingWithdrawal } from '@/hooks/useBaseWithdrawRequests';

const { act, create } = jest.requireActual('react-test-renderer');

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/wagmi', () => ({}));
jest.mock('@/components/Assets/AssetRow', () => 'AssetRow');
jest.mock('@/components/Assets/PortfolioIcon', () => 'PortfolioIcon');
jest.mock('@/lib/portfolio', () => ({
  sumKnownValues: (values: (number | undefined)[]) => ({
    total: values.reduce<number>((sum, value) => sum + (value ?? 0), 0),
    complete: values.every(value => value !== undefined),
  }),
}));

const pending = (vault: PendingWithdrawal['vault'], amountUsd = 100): PendingWithdrawal => ({
  clientTxId: `${vault}-request`,
  vault,
  amountUsd,
  timestamp: '1798468585',
});

describe('withdrawingSubtitle', () => {
  it('gives each asset its own wait', () => {
    expect(withdrawingSubtitle([pending('USD')])).toBe(WITHDRAWING_SUBTITLE);
    expect(withdrawingSubtitle([pending('ETH')])).toBe(WITHDRAWING_SUBTITLE_ETH);
    expect(withdrawingSubtitle([pending('BTC')])).toBe(WITHDRAWING_SUBTITLE_BTC);
  });

  it('never tells a soBTC withdrawal it takes 24 hours', () => {
    expect(withdrawingSubtitle([pending('BTC')])).toBe(
      'On its way to your wallet · usually within 4 days',
    );
  });

  it('shows the longest wait when several are pending, in any order', () => {
    expect(withdrawingSubtitle([pending('USD'), pending('ETH')])).toBe(WITHDRAWING_SUBTITLE_ETH);
    expect(withdrawingSubtitle([pending('ETH'), pending('BTC')])).toBe(WITHDRAWING_SUBTITLE_BTC);
    expect(withdrawingSubtitle([pending('BTC'), pending('USD')])).toBe(WITHDRAWING_SUBTITLE_BTC);
  });
});

describe('withdrawingIcon', () => {
  it('is the asset paid out when every request pays the same one', () => {
    expect(withdrawingIcon([pending('USD')])).toEqual({ type: 'kind', kind: 'usdc' });
    expect(withdrawingIcon([pending('ETH')])).toEqual({ type: 'kind', kind: 'eth' });
    expect(withdrawingIcon([pending('BTC'), pending('BTC')])).toEqual({
      type: 'token',
      symbol: 'WBTC',
    });
  });

  it('is the dollar mark for a mix', () => {
    expect(withdrawingIcon([pending('BTC'), pending('ETH')])).toEqual({
      type: 'kind',
      kind: 'usdc',
    });
  });
});

it('draws a soBTC withdrawal with the WBTC mark and its own wait', () => {
  let root: any;
  act(() => {
    root = create(<WithdrawingRow withdrawals={[pending('BTC', 5099.12)]} />);
  });

  const row = root.root.findByType('AssetRow');
  expect(row.props.value).toBe(5099.12);
  expect(row.props.subtitle).toBe(WITHDRAWING_SUBTITLE_BTC);
  expect(row.props.icon.props).toEqual({ symbol: 'WBTC' });
});
