import React from 'react';

import AiApiDashboard from '@/components/AiApi/AiApiDashboard';
import { track } from '@/lib/analytics';

import type { AiApiOverview } from '@/lib/types/ai-api';
jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => ({ uri: path }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * "Add funds" on the AI API dashboard: always there, not only in the banner
 * shown once the Wallet runs short, so money can go in before the agents stop.
 */

// Web, where credits can be bought.
jest.mock('@/lib/aiApiCredits', () => ({ CAN_BUY_AI_API_CREDITS: true }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('expo-clipboard', () => ({}));
jest.mock('@/components/Card/NewCardDetails/icons', () => ({
  CheckIcon: 'CheckIcon',
  CopyIcon: 'CopyIcon',
}));
jest.mock('@/components/Insights/SpendingBars', () => ({ DailyBars: 'DailyBars' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
// Its barrel reaches wagmi's ESM build, which does not load under jest-expo.
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/errors', () => ({ showErrorToast: jest.fn() }));
jest.mock('@/hooks/useAiApi', () => ({
  useAllowAiApiCharges: () => ({ allow: jest.fn(), isAllowing: false }),
  useRetryAiApiBilling: () => ({ mutate: jest.fn(), isPending: false }),
}));

const overview = (billing: Partial<AiApiOverview['billing']> = {}): AiApiOverview => ({
  available: true,
  cashbackRate: 0.5,
  cashbackMonthlyCapUsd: 0,
  cashbackTier: 'Core',
  cashbackSettlementDays: 7,
  baseUrl: null,
  limitOptionsUsd: [10, 50],
  maxMonthlyLimitUsd: 500,
  maxKeys: 5,
  models: [],
  defaultModel: null,
  month: { key: '2026-11', spentUsd: 3, cashbackUsd: 1.5, requests: 12, resetsAt: '2026-12-01' },
  daily: [{ day: '2026-11-01', spentUsd: 3 }],
  keys: [
    {
      id: 'k1',
      name: 'Agent',
      last4: 'abcd',
      monthlyLimitUsd: 50,
      spentThisMonthUsd: 3,
      cashbackThisMonthUsd: 1.5,
      requestsThisMonth: 12,
      status: 'active',
      lastUsedAt: null,
      createdAt: '2026-11-01T00:00:00Z',
    } as AiApiOverview['keys'][number],
  ],
  topModels: [],
  account: { paused: false, pausedReason: null, pausedAt: null },
  billing: {
    configured: true,
    chainId: 8453,
    moduleAddress: '0x0000000000000000000000000000000000000001',
    periodSeconds: 2_592_000,
    mandate: null,
    requiredMandateUsd: 50,
    needsMandate: false,
    walletBalanceUsd: 25,
    billingTokens: ['USDC'],
    openChargeUsd: 0,
    walletShort: false,
    walletShortfallUsd: 0,
    ...billing,
  },
  cashback: { pendingUsd: 0, paidUsd: 0 },
});

const render = (
  data: AiApiOverview,
  onAddFunds = jest.fn(),
  props: Partial<React.ComponentProps<typeof AiApiDashboard>> = {},
) => {
  let tree: any;
  act(() => {
    tree = create(
      <AiApiDashboard
        overview={data}
        canCreateKey
        onOpenKey={jest.fn()}
        onNewKey={jest.fn()}
        onOpenSetup={jest.fn()}
        onOpenHowItWorks={jest.fn()}
        onOpenModels={jest.fn()}
        onAddFunds={onAddFunds}
        onBuyCredits={jest.fn()}
        onChangePayment={jest.fn()}
        {...props}
      />,
    );
  });
  return tree;
};

const addFundsButtons = (tree: any) =>
  tree.root.findAll(
    (node: any) =>
      node.props.accessibilityRole === 'button' &&
      node.props.accessibilityLabel === 'Add funds' &&
      typeof node.props.onPress === 'function',
  );

describe('AiApiDashboard: Add funds', () => {
  beforeEach(() => jest.clearAllMocks());

  it('is offered while the Wallet has enough, with no banner asking for it', () => {
    const onAddFunds = jest.fn();
    const tree = render(overview(), onAddFunds);

    const [button] = addFundsButtons(tree);
    expect(button).toBeDefined();
    act(() => button.props.onPress());

    expect(onAddFunds).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('ai_api_add_funds_pressed', { source: 'dashboard' });
  });

  it('stays beside the banner once the Wallet runs short', () => {
    const tree = render(overview({ walletShort: true, walletShortfallUsd: 4.2 }));
    expect(addFundsButtons(tree).length).toBeGreaterThanOrEqual(1);
  });
});

describe('AiApiDashboard: paying by card', () => {
  const credits = { canBuy: true, optionsUsd: [10, 25], balanceUsd: 12, shortfallUsd: 0 };
  const byCard = (over: Partial<typeof credits> = {}) =>
    overview({
      paymentMethod: 'card',
      credits: { ...credits, ...over },
      // What the Wallet would say. None of it concerns a card user.
      needsMandate: true,
      walletShort: true,
      walletBalanceUsd: null,
      billingTokens: [],
    });
  const text = (tree: any) => JSON.stringify(tree.toJSON());

  it('shows the credits and none of the Wallet or cashback messages', () => {
    const data = byCard();
    data.cashbackMonthlyCapUsd = 50;
    data.account = { paused: true, pausedReason: 'wallet_empty', pausedAt: null };
    const shown = text(render(data));

    expect(shown).toContain('$12.00');
    expect(shown).not.toMatch(/cashback|Allow charges|Add funds|from your Wallet|are paused/i);
  });

  it('asks for credits once they run short, below zero included', () => {
    const onBuyCredits = jest.fn();
    const tree = render(byCard({ balanceUsd: -0.12, shortfallUsd: 1.12 }), jest.fn(), {
      onBuyCredits,
    });
    expect(text(tree)).toContain('You have −$0.12 of credits left. Add at least $1.12');
    act(() =>
      tree.root.findAll((n: any) => n.props.actionLabel === 'Buy credits')[0].props.onAction(),
    );
    expect(onBuyCredits).toHaveBeenCalledTimes(1);
  });

  it('does not ask for more while a payment is on its way', () => {
    const shown = text(
      render(byCard({ shortfallUsd: 1 }), jest.fn(), { notice: 'Adding your credits' }),
    );
    expect(shown).toContain('Adding your credits');
    expect(shown).not.toContain('are paused');
  });

  it('shows credits that are not enough to leave the Wallet, and what is missing', () => {
    const wallet = (over: object) =>
      text(render(overview({ paymentMethod: 'wallet', walletBalanceUsd: 3, ...over })));
    const lacking = { ...credits, shortfallUsd: 7 };
    const short = wallet({ credits: lacking });
    expect(short).toContain('Paid from');
    expect(short).toContain('Card credits');
    expect(short).toContain('Needs $7.00 more to run your agents');

    const paused = { walletShort: true, walletShortfallUsd: 16 };
    expect(wallet({ ...paused, credits: lacking })).toContain(
      'Your $12.00 of credits needs $7.00 more to run them instead',
    );
    expect(wallet({ ...paused, credits: null })).not.toContain('of credits');
    expect(wallet({ credits })).toContain('Not in use right now');
    expect(wallet({ credits: { ...credits, balanceUsd: 0 } })).not.toContain('Card credits');
  });

  it('offers the choice only when the backend sends credits', () => {
    expect(text(render(overview({ paymentMethod: 'wallet', credits })))).toContain(
      'Payment method',
    );
    expect(text(render(overview({ credits: null })))).not.toContain('Payment method');
    expect(text(render(overview()))).not.toContain('Payment method');
  });
});
