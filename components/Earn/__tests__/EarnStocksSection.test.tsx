import React from 'react';

import EarnStocksSection, {
  matchesStock,
  sortStockProducts,
} from '@/components/Earn/EarnStocksSection';
import { type EarnProduct } from '@/components/Earn/EarnView';
import { getStockVault } from '@/constants/stockVaults';
import { VaultType } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/ui/skeleton', () => 'Skeleton');
jest.mock('@/components/Earn/YieldIcon', () => 'YieldIcon');
jest.mock('@/components/StockTickerIcon', () => 'StockTickerIcon');
jest.mock('lucide-react-native', () => ({ ChevronRight: 'ChevronRight' }));
jest.mock('@/lib/wagmi', () => ({}));
jest.mock('@/components/Earn/EarnChips', () => {
  const { createElement } = jest.requireActual('react');
  return {
    ApyTag: ({ apy, emptyLabel }: { apy?: number; emptyLabel?: string }) =>
      apy
        ? createElement('Text', null, `${apy.toFixed(1)}% APY`)
        : createElement('Text', null, emptyLabel),
  };
});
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
  product(VaultType.META, { valueUsd: 1283, shareAmount: 2, underlyingAmount: 2.0001 }),
  product(VaultType.TSLA),
];

let root: any;
const onOpenProduct = jest.fn();
const onSeeAll = jest.fn();
const render = (props: Partial<React.ComponentProps<typeof EarnStocksSection>> = {}) =>
  act(() => {
    root = create(
      <EarnStocksSection
        products={all}
        quotes={{
          [VaultType.AAPL]: { priceUsd: 271.4, changePercent: 1.24 },
          [VaultType.NVDA]: { priceUsd: 188.15, changePercent: -0.86 },
          [VaultType.AMZN]: { priceUsd: 226.7 },
        }}
        isLoading={false}
        onOpenProduct={onOpenProduct}
        onSeeAll={onSeeAll}
        {...props}
      />,
    );
  });
const textContent = () =>
  root.root
    .findAllByType('Text')
    .map((node: any) => node.children.filter((item: any) => typeof item === 'string').join(''))
    .join(' | ');
afterEach(() => {
  act(() => root?.unmount());
  jest.clearAllMocks();
});

it('lists four stocks, positions first, then See all (Figma 30349:14358)', () => {
  render();
  const text = textContent();
  expect(text.startsWith('Stocks | META Yield')).toBe(true);
  expect(text).toContain('META Yield | 1.9% APY | $1,283.00 | 2.0001 METAc');
  expect(text).toContain('AAPL Yield | 1.9% APY | $271.40 | +1.24% today');
  expect(text).toContain('NVDA Yield | 1.9% APY | $188.15 | −0.86% today');
  // No change known: the price alone.
  expect(text).toContain('AMZN Yield | 1.9% APY | $226.70 | See all');
  expect(text).not.toContain('MSFT Yield');
  expect(text).not.toContain('TSLA Yield');
});

it('opens a stock and the Stocks page', () => {
  render();
  act(() => root.root.findByProps({ accessibilityLabel: 'Open AAPL Yield' }).props.onPress());
  expect(onOpenProduct).toHaveBeenCalledWith(VaultType.AAPL);
  act(() => root.root.findByProps({ accessibilityLabel: 'See all stocks' }).props.onPress());
  expect(onSeeAll).toHaveBeenCalled();
});

it('shows a dash for a stock with no price, never $0', () => {
  render({ quotes: undefined, products: [product(VaultType.TSLA)] });
  expect(textContent()).toContain('TSLA Yield | 1.9% APY | —');
});

it('draws nothing with no stocks to offer', () => {
  render({ products: [] });
  expect(root.toJSON()).toBeNull();
});

it('sorts positions by value, keeping the catalog order otherwise', () => {
  const sorted = sortStockProducts([
    product(VaultType.AAPL),
    product(VaultType.NVDA, { valueUsd: 10, shareAmount: 1 }),
    product(VaultType.AMZN),
    product(VaultType.MSFT, { valueUsd: 50, shareAmount: 1 }),
  ]);
  expect(sorted.map(item => item.type)).toEqual([
    VaultType.MSFT,
    VaultType.NVDA,
    VaultType.AAPL,
    VaultType.AMZN,
  ]);
});

it('matches a stock by ticker, company or token, ignoring case', () => {
  const apple = getStockVault(VaultType.AAPL)!;
  expect(matchesStock(apple, '')).toBe(true);
  expect(matchesStock(apple, 'aapl')).toBe(true);
  expect(matchesStock(apple, 'Apple')).toBe(true);
  expect(matchesStock(apple, 'aaplc')).toBe(true);
  // A held row can show its share symbol before the underlying amount is read.
  expect(matchesStock(apple, 'soAAPL')).toBe(true);
  expect(matchesStock(apple, 'tesla')).toBe(false);
});

it('draws a stock yield with its ticker badge, not the company logo', () => {
  render({ products: [product(VaultType.AAPL)] });
  expect(root.root.findAllByType('YieldIcon')).toHaveLength(1);
  expect(root.root.findAllByType('StockTickerIcon')).toHaveLength(0);
});
