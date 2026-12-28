import React from 'react';

import AiApiCreateKeySheet from '@/components/AiApi/AiApiCreateKeySheet';

import type { AiApiBilling } from '@/lib/types/ai-api';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

const mockCreateKey = jest.fn();
const mockSetMethod = jest.fn();
const mockBuyCredits = jest.fn();

jest.mock('@/lib/aiApiCredits', () => ({ CAN_BUY_AI_API_CREDITS: true }));
jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => ({ uri: path }) }));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('expo-clipboard', () => ({}));
jest.mock('@/components/Card/NewCardDetails/icons', () => ({ CheckIcon: 'I', CopyIcon: 'I' }));
jest.mock('@/components/Card/NewCardDetails/SpendMode/CardBottomSheet', () => ({
  __esModule: true,
  default: ({ children }: any) => children({ session: 1, topPadding: 0, presentation: 'sheet' }),
}));
jest.mock('@/components/Card/NewCardDetails/SpendMode/SheetTextInput', () => 'SheetTextInput');
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: false }) }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('@/hooks/useAiApi', () => ({
  useCreateAiApiKey: () => ({ createKey: mockCreateKey, isCreating: false }),
  useSetAiApiPaymentMethod: () => ({ setMethod: mockSetMethod, isChanging: false }),
  useBuyAiApiCredits: () => ({ buyCredits: mockBuyCredits, isOpening: false }),
}));

const billing = (over: Partial<AiApiBilling> = {}) =>
  ({
    walletBalanceUsd: 0,
    billingTokens: ['USDC'],
    openChargeUsd: 0,
    paymentMethod: 'wallet',
    credits: { canBuy: true, optionsUsd: [10, 25], balanceUsd: 0, shortfallUsd: 0 },
    ...over,
  }) as AiApiBilling;

const render = (value: AiApiBilling, shortfallUsd: number | null) => {
  let tree: any;
  act(() => {
    tree = create(
      <AiApiCreateKeySheet
        isOpen
        onOpenChange={jest.fn()}
        suspended={false}
        limitOptions={[10, 50]}
        maxLimitUsd={500}
        cashbackRate={0.1}
        billing={value}
        onCreated={jest.fn()}
        shortfallUsd={shortfallUsd}
        onFund={jest.fn()}
        onRefresh={jest.fn()}
      />,
    );
  });
  return tree;
};
const press = async (tree: any, label: RegExp) => {
  const [node] = tree.root.findAll(
    (n: any) =>
      typeof n.props.onPress === 'function' &&
      (label.test(n.props.accessibilityLabel ?? '') ||
        n.findAll((c: any) => c.type === 'Text' && label.test([c.props.children].flat().join('')))
          .length === 1),
  );
  await act(async () => node.props.onPress());
};
const name = (tree: any) =>
  act(() => tree.root.findByType('SheetTextInput').props.onChangeText('My laptop'));

beforeEach(() => {
  jest.clearAllMocks();
  mockCreateKey.mockResolvedValue(null);
});

it('lets a new user pick card and buy credits without touching the Wallet', async () => {
  const tree = render(billing(), 1);
  name(tree);
  await press(tree, /^Card,/);
  expect(mockSetMethod).not.toHaveBeenCalled();

  await press(tree, /^Buy \$10 of credits$/);
  expect(mockBuyCredits).toHaveBeenCalledWith({
    amountUsd: 10,
    balanceUsd: 0,
    draft: expect.objectContaining({ name: 'My laptop', limit: 50 }),
  });
  expect(mockCreateKey).not.toHaveBeenCalled();
});

it('keeps the total bought from before paying, unknown when the backend did not say', async () => {
  const credits = { canBuy: true, optionsUsd: [10], balanceUsd: 0, shortfallUsd: 0 };
  for (const [purchasedUsd, value] of [
    [40, billing({ credits: { ...credits, purchasedUsd: 40 } })],
    [undefined, billing({ credits })],
  ] as const) {
    const tree = render(value, 1);
    await press(tree, /^Card,/);
    await press(tree, /^Buy \$10 of credits$/);
    expect(mockBuyCredits.mock.lastCall[0].purchasedUsd).toBe(purchasedUsd);
  }
});

it('says when the amount picked would leave the Wallet paying', async () => {
  const tree = render(
    billing({
      credits: { canBuy: true, optionsUsd: [10, 25], balanceUsd: 5, shortfallUsd: 21 },
    }),
    1,
  );
  const shown = () => JSON.stringify(tree.toJSON());
  expect(shown()).toContain('$5.00 of credits left · $21.00 more needed');
  await press(tree, /^Card,/);
  expect(shown()).toContain('use your credits instead of your Wallet');

  // The key's own limit has a $10 too: the amounts are the radios.
  const amounts = tree.root.findAll(
    (n: any) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function',
  );
  const ten = amounts.find((n: any) => n.findAllByType('Text')[0]?.props.children === '$10');
  act(() => ten.props.onPress());
  expect(shown()).toContain(
    'Your agents need at least $21.00 to run on credits. With this amount, you keep paying from your Wallet.',
  );
  expect(shown()).not.toContain('use your credits instead of your Wallet');
});

it('survives credits without amounts', async () => {
  const tree = render(billing({ credits: { canBuy: true, balanceUsd: 0, shortfallUsd: 0 } }), 1);
  await press(tree, /^Card,/);
  await press(tree, /^Buy credits$/);
  expect(mockBuyCredits).not.toHaveBeenCalled();
});

it('creates the key for a card user whatever the Wallet holds', async () => {
  const tree = render(
    billing({
      paymentMethod: 'card',
      walletBalanceUsd: null,
      billingTokens: [],
      credits: { canBuy: true, optionsUsd: [10, 25], balanceUsd: 10, shortfallUsd: 0 },
    }),
    0,
  );
  name(tree);
  await press(tree, /^Create key$/);
  expect(mockCreateKey).toHaveBeenCalledWith({ name: 'My laptop', monthlyLimitUsd: 50 });
  expect(JSON.stringify(tree.toJSON())).not.toMatch(/ back on paid usage/);
});

it('changes at once when the credits already cover it', async () => {
  mockSetMethod.mockResolvedValue({ status: 'changed' });
  const tree = render(
    billing({ credits: { canBuy: true, optionsUsd: [10], balanceUsd: 8, shortfallUsd: 0 } }),
    1,
  );
  await press(tree, /^Card,/);
  expect(mockSetMethod).toHaveBeenCalledWith('card');
});

it('shows no choice without credits from the backend', () => {
  const shown = JSON.stringify(render(billing({ credits: undefined }), 0).toJSON());
  expect(shown).toContain('Paid from');
  expect(shown).not.toContain('Pay with');
});
