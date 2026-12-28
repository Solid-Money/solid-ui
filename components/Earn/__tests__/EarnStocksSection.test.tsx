import React from 'react';
import { TextInput } from 'react-native';
import { router } from 'expo-router';

import EarnStocksSection from '@/components/Earn/EarnStocksSection';
import { type EarnProduct } from '@/components/Earn/EarnView';
import StocksScreen from '@/components/Earn/StocksScreen';
import { useStockProducts } from '@/components/Earn/useStockProducts';
import { stockPagePath } from '@/constants/path';
import { getStockVault } from '@/constants/stockVaults';
import { useActivity } from '@/hooks/useActivity';
import { useStockPrices } from '@/hooks/useStockPrices';
import { type ActivityEvent, TransactionStatus, TransactionType, VaultType } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/ui/skeleton', () => 'Skeleton');
jest.mock('@/components/Earn/YieldIcon', () => 'YieldIcon');
jest.mock('@/components/Navbar/HeaderHelpButton', () => 'HeaderHelpButton');
jest.mock('@/components/PageLayout', () => 'PageLayout');
jest.mock('@/components/Savings/NewSavings/SavingsHelpModal', () => 'SavingsHelpModal');
jest.mock('lucide-react-native', () => ({ ChevronRight: 'ChevronRight', Search: 'Search' }));
jest.mock('expo-image', () => ({ Image: 'StockEarningDot' }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/wagmi', () => ({}));
jest.mock('@/components/Earn/useStockProducts', () => ({ useStockProducts: jest.fn() }));
jest.mock('@/hooks/useActivity', () => ({ useActivity: jest.fn() }));
jest.mock('@/hooks/useStockPrices', () => ({ useStockPrices: jest.fn() }));
// The Turn on Stocks gate, for a Safe already on v3: a row's press goes straight through.
// Mocked so the sheet and its chain reads stay out of this spec.
jest.mock('@/components/Stocks/TurnOn/StocksTurnOnProvider', () => ({
  useRequireStocks: () => (intent: { action: () => void }) => intent.action(),
}));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

const product = (type: VaultType, overrides: Partial<EarnProduct> = {}): EarnProduct => ({
  type,
  valueUsd: 0,
  shareAmount: 0,
  apy: 1.9,
  isApyLoading: false,
  ...overrides,
});

const all = [
  product(VaultType.AAPL),
  product(VaultType.NVDA),
  product(VaultType.AMZN),
  product(VaultType.MSFT),
  product(VaultType.META),
  product(VaultType.TSLA),
];
const quotes = {
  [VaultType.AAPL]: { priceUsd: 271.4, changePercent: 1.24, changeUsd: 16.74 / 5.04 },
  [VaultType.NVDA]: { priceUsd: 188.15, changePercent: 2.08, changeUsd: 15.33 / 4 },
  [VaultType.AMZN]: { priceUsd: 226.7, changeUsd: -3.28 / 3 },
  [VaultType.MSFT]: { priceUsd: 512.3, changePercent: -0.86 },
};
const token = (type: VaultType, units: bigint) => ({
  stock: getStockVault(type)!,
  balance: units * 100_000_000n,
  decimals: 8,
});
const heldProducts = [
  product(VaultType.AAPL, { valueUsd: 825.38, shareAmount: 3, underlyingAmount: 3.04 }),
  product(VaultType.NVDA, { valueUsd: 752.6, shareAmount: 4, apy: 1.8 }),
  product(VaultType.MSFT),
];
const heldTokens = [token(VaultType.AAPL, 2n), token(VaultType.AMZN, 3n)];
const buy = (symbol: string, usd: string, units: string): ActivityEvent => ({
  clientTxId: symbol,
  title: '',
  timestamp: '1764633600',
  type: TransactionType.SWAP,
  status: TransactionStatus.SUCCESS,
  amount: usd,
  symbol: 'USDC',
  metadata: { inputToken: 'USDC', inputAmount: usd, outputToken: symbol, outputAmount: units },
});
const activities = [
  buy('AAPLc', '400', '2'),
  buy('NVDAc', '684.20', '4'),
  buy('AMZNc', '722', '3'),
];

let root: any;
const onOpenProduct = jest.fn();
const onSeeAll = jest.fn();
const render = (props: Partial<React.ComponentProps<typeof EarnStocksSection>> = {}) =>
  act(() => {
    root = create(
      <EarnStocksSection
        products={all}
        stockTokens={[]}
        quotes={quotes}
        activities={[]}
        isLoading={false}
        onOpenProduct={onOpenProduct}
        onSeeAll={onSeeAll}
        {...props}
      />,
    );
  });
const renderAllStocks = (
  products: EarnProduct[],
  stockTokens: typeof heldTokens,
  history: ActivityEvent[] = [],
) => {
  jest.mocked(useStockPrices).mockReturnValue({ data: quotes, isLoading: false });
  jest.mocked(useStockProducts).mockReturnValue({ products, stockTokens, isLoading: false });
  jest
    .mocked(useActivity)
    .mockReturnValue({ activities: history } as ReturnType<typeof useActivity>);
  act(() => {
    root = create(<StocksScreen />);
  });
};
const textContent = () =>
  root.root
    .findAllByType('Text')
    .map((node: any) => node.children.filter((item: any) => typeof item === 'string').join(''))
    .join(' | ')
    .replaceAll('\u00a0', ' ');
const getButton = (accessibilityLabel: string) =>
  root.root.findAllByProps({ accessibilityLabel })[0];

afterEach(() => {
  act(() => root?.unmount());
  jest.clearAllMocks();
});

it('shows four picks with quotes and See all for someone without holdings', () => {
  render();
  const text = textContent();
  expect(text.startsWith('Stocks | Apple | 1.9% APY | AAPL | $271.40 | +1.24% today')).toBe(true);
  expect(text).toContain('NVIDIA | 1.9% APY | NVDA | $188.15 | +2.08% today');
  expect(text).toContain('Amazon | 1.9% APY | AMZN | $226.70');
  expect(text).toContain('Microsoft | 1.9% APY | MSFT | $512.30 | −0.86% today | See all');
  expect(text).not.toContain('Meta');
  expect(text).not.toContain('Tesla');
});

it('shows only owned stocks with the portfolio value and unrealized return', () => {
  render({ products: heldProducts, stockTokens: heldTokens, activities });
  const text = textContent();
  expect(
    text.startsWith(
      'Stocks | $2,800.88 | Apple | 1.9% APY | AAPL | $1,368.18 | +$142.80 (+35.7%) all time',
    ),
  ).toBe(true);
  expect(text).toContain('NVIDIA | 1.8% APY | NVDA | $752.60 | +$68.40 (+10.0%) all time');
  expect(text).toContain('Amazon | AMZN | $680.10 | −$41.90 (−5.8%) all time | See all');
  expect(text).not.toMatch(/Microsoft|shares|not earning|No yield|today/);
  expect(root.root.findAllByType('StockEarningDot')).toHaveLength(0);
});

it('opens a held stock and the Stocks page', () => {
  render({ products: heldProducts, stockTokens: heldTokens });
  act(() => getButton('Open Apple').props.onPress());
  expect(onOpenProduct).toHaveBeenCalledWith(VaultType.AAPL);
  act(() => getButton('See all stocks').props.onPress());
  expect(onSeeAll).toHaveBeenCalled();
});

it('shows a dash for a stock with no price', () => {
  render({ quotes: undefined, products: [product(VaultType.TSLA)] });
  expect(textContent()).toContain('Tesla | 1.9% APY | TSLA | —');
});

it('draws nothing with no stocks to offer', () => {
  render({ products: [] });
  expect(root.toJSON()).toBeNull();
});

it('caps the preview at the four largest holdings', () => {
  render({
    products: all.map((item, index) => ({ ...item, shareAmount: 1, valueUsd: 100 * (index + 1) })),
  });
  expect(textContent().match(/Tesla|Meta|Microsoft|Amazon|NVIDIA|Apple/g)).toEqual([
    'Tesla',
    'Meta',
    'Microsoft',
    'Amazon',
  ]);
  expect(textContent()).toContain('Stocks | $2,100.00');
});

it('shows the wallet-only holding without a gain when the purchase price is unknown', () => {
  render({ products: [], stockTokens: [token(VaultType.AAPL, 1n)] });
  expect(textContent()).toBe('Stocks | $271.40 | Apple | AAPL | $271.40 | See all');
});

it('omits the APY tag when the rate is zero', () => {
  render({ products: [product(VaultType.AAPL, { apy: 0 })] });
  expect(textContent()).toContain('Apple | AAPL | $271.40 | +1.24% today');
});

it('draws a stock yield with YieldIcon, the company logo', () => {
  render({ products: [product(VaultType.AAPL)] });
  expect(root.root.findAllByType('YieldIcon')).toHaveLength(1);
});

it('groups owned stocks once and keeps the portfolio total while searching', () => {
  renderAllStocks(heldProducts, heldTokens, activities);
  expect(textContent()).toContain('Your stocks | $2,800.88 | Apple');
  expect(textContent()).toContain('Earning yield | Microsoft');
  expect(textContent()).toContain('+$142.80 (+35.7%) all time');
  expect(textContent()).toContain('−0.86% today');
  expect(textContent().match(/Apple/g)).toHaveLength(1);

  act(() => root.root.findByType(TextInput).props.onChangeText('soAAPL'));
  expect(textContent()).toContain('Your stocks | $2,800.88 | Apple');
  expect(textContent()).not.toMatch(/NVIDIA|Microsoft|Amazon/);
  act(() => getButton('Open Apple').props.onPress());
  expect(router.push).toHaveBeenCalledWith(stockPagePath('AAPL'));
});

it('hides the owned section when the wallet and vaults are empty', () => {
  renderAllStocks(all, []);
  expect(textContent()).not.toContain('Your stocks');
  expect(textContent()).toContain('Earning yield | Apple');
});

it('shows an unknown total when any holding has no price', () => {
  renderAllStocks(heldProducts, [...heldTokens, token(VaultType.TSLA, 1n)]);
  expect(textContent()).toContain('Your stocks | — | Apple');
  expect(textContent()).toContain('Tesla | TSLA | —');
});
