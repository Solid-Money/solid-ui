import React from 'react';

import CardFundOptions from '@/components/Card/CardFund/CardFundOptions';
import { RHINO_ASSETS, RHINO_ASSETS_WITH_BITCOIN } from '@/lib/__tests__/rhinoFixtures';
import {
  CARD_FUND_MOVE_COPY,
  RAIN_CARD_FUND_SECTIONS,
  WIREX_CARD_FUND_SECTIONS,
} from '@/lib/utils/cardFunding';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * "Fund your card", step 1.
 *
 * Cash App is a USD method, so it is listed under USD, beside Credit card, rather
 * than as a row of its own at the bottom of the list — and an issuer with no
 * USD section (Wirex) does not offer it at all.
 */

jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('lucide-react-native', () => ({
  Building2: 'Building2',
  CreditCard: 'CreditCard',
  Zap: 'Zap',
}));
jest.mock('@/assets/images/apple-pay-circle', () => 'ApplePayCircle');
// Its Google mark reaches `lib/assets`, which does not load under jest-expo.
jest.mock('@/components/WalletTopUp/WalletTopUpIcon', () => 'WalletTopUpIcon');
jest.mock('@/assets/images/fund-external-wallet', () => 'FundExternalWallet');
jest.mock('@/assets/images/fund-move-savings', () => 'FundMoveSavings');
jest.mock('@/components/Card/CardFund/CardFundGroup', () => 'CardFundGroup');
jest.mock('@/components/Card/CardFund/CardFundRow', () => 'CardFundRow');
jest.mock('@/components/NeedHelp', () => 'NeedHelp');
// The real module pulls `lib/assets`, which does not load under jest-expo; the
// sections and copy come from the leaf module it re-exports them from.
jest.mock('@/components/Card/CardFund/constants', () => ({
  ...jest.requireActual('@/lib/utils/cardFunding'),
  CARD_FUND_CASH_DEPOSIT_VISIBLE_ROWS: 4,
  CARD_FUND_TOKENS: [
    { symbol: 'USDC', icon: 'usdc' },
    { symbol: 'USDT', icon: 'usdt' },
  ],
  CARD_FUND_USD_ICON: 'usd',
  getCardFundNetworkChips: () => [],
  getCardFundTokenIcon: (symbol: string) => symbol.toLowerCase(),
}));
// rhino.fi's routes, which decide the crypto rows, and the new-tokens gate.
jest.mock('@/hooks/useRhinoDepositAssets', () => ({
  useOfferedRhinoDepositAssets: () => mockRhino.current,
}));
jest.mock('@/hooks/useDepositTokensAccess', () => ({
  useDepositTokensAccess: () => ({ isEnabled: mockAccess.isEnabled, isLoading: false }),
}));
jest.mock('@/components/Card/CardFund/localCurrencies', () => ({
  CARD_FUND_LOCAL_CURRENCIES: [
    { code: 'EUR', icon: null },
    { code: 'BRL', icon: null },
  ],
  getCardFundLocalPaymentMethods: () => [],
}));
// DepositUsdOptions is loaded for the USD chips it shares with the wallet's cash
// list. Its own screen's hooks and stores are never called here, only stubbed so
// the module loads.
jest.mock(
  '@/components/DepositOption/VirtualAccountDetails/VirtualAccountApplyDialog',
  () => 'VirtualAccountApplyDialog',
);
jest.mock('@/hooks/useCardProvider', () => ({}));
// Its import graph reaches react-native-mmkv, whose native module does not load
// under jest-expo; the local-currency rows only need its answer.
jest.mock('@/hooks/useTransfiCountryAvailability', () => ({
  useTransfiCountryAvailability: () => ({ isAvailable: true }),
}));
jest.mock('@/hooks/useFeatureAccess', () => ({}));
jest.mock('@/hooks/useOrchestra', () => ({}));
jest.mock('@/hooks/useVirtualAccountEntry', () => ({}));
jest.mock('@/lib/analytics', () => ({}));
jest.mock('@/lib/errors', () => ({}));
jest.mock('@/store/useDepositStore', () => ({}));
jest.mock('@/store/useOrchestraStore', () => ({}));

type Props = React.ComponentProps<typeof CardFundOptions>;

const mockRhino: { current: any } = { current: { status: 'ready', assets: RHINO_ASSETS } };
const mockAccess = { isEnabled: true };

const render = (props: Partial<Props>) => {
  let root: any;
  act(() => {
    root = create(<CardFundOptions onTokenPress={jest.fn()} {...props} />);
  });
  return root;
};

const rowsOf = (root: any) => root.root.findAllByType('CardFundRow');
const titlesOf = (root: any) => rowsOf(root).map((row: any) => row.props.title);
const rowTitled = (root: any, title: string) =>
  rowsOf(root).find((row: any) => row.props.title === title);

/** What the Rain modals pass to a whitelisted user, less Cash App. */
const RAIN_PROPS: Partial<Props> = {
  sections: RAIN_CARD_FUND_SECTIONS,
  isCreditCardAvailable: true,
  onUsdPress: jest.fn(),
  onLocalCurrencyPress: jest.fn(),
  onMoveFromSavingsPress: jest.fn(),
  onExternalWalletPress: jest.fn(),
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mockRhino.current = { status: 'ready', assets: RHINO_ASSETS };
  mockAccess.isEnabled = true;
});

it('names Cash App on the USD row instead of giving it a row at the bottom', () => {
  const root = render({ ...RAIN_PROPS, isCashAppAvailable: true });
  expect(titlesOf(root)).not.toContain('Cash App');
  expect(rowTitled(root, 'USD').props.chips).toEqual(['ACH', 'Wire', 'Credit card', 'Cash App']);
  act(() => root.unmount());
});

it('leaves Cash App off the USD row where it is not offered', () => {
  const root = render(RAIN_PROPS);
  expect(titlesOf(root)).not.toContain('Cash App');
  expect(rowTitled(root, 'USD').props.chips).toEqual(['ACH', 'Wire', 'Credit card']);
  act(() => root.unmount());
});

it('leaves Credit card off the USD row for a user who is not whitelisted', () => {
  const root = render({ ...RAIN_PROPS, isCreditCardAvailable: false, isCashAppAvailable: true });
  expect(rowTitled(root, 'USD').props.chips).toEqual(['ACH', 'Wire', 'Cash App']);
  act(() => root.unmount());
});

it('offers Wirex no Cash App, even where it is available, having no USD section', () => {
  const root = render({
    sections: WIREX_CARD_FUND_SECTIONS,
    isCashAppAvailable: true,
    onLocalCurrencyPress: jest.fn(),
    onMoveFromSavingsPress: jest.fn(),
  });
  const titles = titlesOf(root);
  expect(titles).not.toContain('USD');
  expect(titles).not.toContain('Cash App');
  act(() => root.unmount());
});

it('lists the stablecoin rows it is given, EURC included', () => {
  const root = render({
    sections: WIREX_CARD_FUND_SECTIONS,
    // Bundled images are module ids, i.e. numbers.
    tokens: [
      { symbol: 'USDC', icon: 1 },
      { symbol: 'USDT', icon: 2 },
      { symbol: 'EURC', icon: 3 },
    ],
  });
  expect(titlesOf(root).slice(0, 3)).toEqual(['USDC', 'USDT', 'EURC']);
  act(() => root.unmount());
});

it('offers Rain only the dollar stablecoins', () => {
  const root = render(RAIN_PROPS);
  expect(titlesOf(root)).not.toContain('EURC');
  act(() => root.unmount());
});

describe('crypto', () => {
  const withBitcoin = () => {
    mockRhino.current = { status: 'ready', assets: RHINO_ASSETS_WITH_BITCOIN };
  };

  it('lists BTC for Rain once rhino.fi takes it to the card from Bitcoin', () => {
    withBitcoin();
    const onTokenPress = jest.fn();
    const root = render({ ...RAIN_PROPS, onTokenPress });

    const btc = rowTitled(root, 'BTC');
    expect(btc.props.chips).toEqual(['Bitcoin']);
    // After the stablecoins.
    expect(titlesOf(root).slice(0, 3)).toEqual(['USDC', 'USDT', 'BTC']);
    act(() => btc.props.onPress());
    expect(onTokenPress).toHaveBeenCalledWith('BTC');
    act(() => root.unmount());
  });

  it('lists no BTC while rhino.fi has Bitcoin off', () => {
    const root = render(RAIN_PROPS);
    expect(titlesOf(root)).not.toContain('BTC');
    act(() => root.unmount());
  });

  // Released to everyone, with or without the new deposit tokens.
  it('lists BTC for someone not given the new deposit tokens too', () => {
    withBitcoin();
    mockAccess.isEnabled = false;
    const root = render(RAIN_PROPS);
    expect(titlesOf(root)).toContain('BTC');
    act(() => root.unmount());
  });

  it('offers Wirex no BTC', () => {
    withBitcoin();
    const root = render({ sections: WIREX_CARD_FUND_SECTIONS, onLocalCurrencyPress: jest.fn() });
    expect(titlesOf(root)).not.toContain('BTC');
    act(() => root.unmount());
  });
});

describe('Apple Pay / Google Pay top-up', () => {
  const WALLET_TOP_UP = { method: 'apple_pay' as const, needsCard: false, onPress: jest.fn() };

  it('puts the row after the cash deposits for Wirex, above moving funds', () => {
    const onPress = jest.fn();
    const root = render({
      sections: WIREX_CARD_FUND_SECTIONS,
      onLocalCurrencyPress: jest.fn(),
      onMoveFromSavingsPress: jest.fn(),
      moveFromSolidCopy: CARD_FUND_MOVE_COPY.wirex,
      walletTopUp: { ...WALLET_TOP_UP, onPress },
    });
    expect(titlesOf(root)).toEqual(['USDC', 'USDT', 'EUR', 'BRL', 'Apple Pay', 'Move from wallet']);
    const row = rowTitled(root, 'Apple Pay');
    expect(row.props.subtitle).toBe('Top up instantly from a card in Apple Wallet');
    act(() => row.props.onPress());
    expect(onPress).toHaveBeenCalled();
    act(() => root.unmount());
  });

  it('names Google Wallet for Google Pay', () => {
    const root = render({
      sections: WIREX_CARD_FUND_SECTIONS,
      walletTopUp: { ...WALLET_TOP_UP, method: 'google_pay' },
    });
    expect(rowTitled(root, 'Google Pay').props.subtitle).toBe(
      'Top up instantly from a card in Google Wallet',
    );
    act(() => root.unmount());
  });

  it('leaves the row out where the device or the backend said no', () => {
    const root = render({ sections: WIREX_CARD_FUND_SECTIONS });
    expect(titlesOf(root)).not.toContain('Apple Pay');
    expect(titlesOf(root)).not.toContain('Google Pay');
    act(() => root.unmount());
  });

  it('never offers it on a Rain card, whose spend does not come from the Safe', () => {
    const root = render({ ...RAIN_PROPS, walletTopUp: WALLET_TOP_UP });
    expect(titlesOf(root)).not.toContain('Apple Pay');
    act(() => root.unmount());
  });
});
