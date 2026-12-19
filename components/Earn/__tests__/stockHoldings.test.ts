import { parseUnits } from 'viem';

import { matchesStock, stockPosition } from '@/components/Earn/stockHoldings';
import { STOCK_VAULTS } from '@/constants/stockVaults';
import { VaultType } from '@/lib/types';

import type { EarnProduct } from '@/components/Earn/EarnView';

jest.mock('@/lib/wagmi', () => ({}));

const apple = STOCK_VAULTS[0];
const wallet = (units: string) => ({
  stock: apple,
  balance: parseUnits(units, 8),
  decimals: 8,
});
const yieldProduct = (changes: Partial<EarnProduct> = {}): EarnProduct => ({
  type: VaultType.AAPL,
  valueUsd: 0,
  shareAmount: 0,
  apy: 3,
  isApyLoading: false,
  ...changes,
});

it('holds nothing with an empty wallet and no shares, even when the yield is offered', () => {
  expect(stockPosition(apple, wallet('0'), yieldProduct(), 300)).toBeUndefined();
  expect(stockPosition(apple, undefined, undefined, 300)).toBeUndefined();
});

it('values what is in the wallet at the stock price', () => {
  expect(stockPosition(apple, wallet('0.5'), undefined, 300)).toEqual({
    units: 0.5,
    walletUnits: 0.5,
    valueUsd: 150,
  });
});

it('adds the yield at its own value, in the stock tokens it redeems for', () => {
  const product = yieldProduct({ shareAmount: 1, underlyingAmount: 1.02, valueUsd: 306 });
  expect(stockPosition(apple, wallet('0.5'), product, 300)).toEqual({
    units: 1.52,
    walletUnits: 0.5,
    valueUsd: 456,
  });
});

it('values the yield at the stock price when the vault has no value of its own', () => {
  const product = yieldProduct({ shareAmount: 1, underlyingAmount: 1.02, valueUsd: undefined });
  expect(stockPosition(apple, undefined, product, 300)?.valueUsd).toBeCloseTo(306);
});

it('counts a share as one stock token while its redemption is not read', () => {
  const product = yieldProduct({ shareAmount: 2, valueUsd: undefined });
  expect(stockPosition(apple, undefined, product, 10)).toEqual({
    units: 2,
    walletUnits: 0,
    valueUsd: 20,
  });
});

it('still lists a holding with no price, but never values it at $0', () => {
  expect(stockPosition(apple, wallet('0.5'), undefined, undefined)).toEqual({
    units: 0.5,
    walletUnits: 0.5,
    valueUsd: undefined,
  });
});

it('adds wallet and yield in fixed point, without float drift in amount or value', () => {
  const product = yieldProduct({ shareAmount: 0.2, underlyingAmount: 0.2, valueUsd: undefined });
  expect(stockPosition(apple, wallet('0.1'), product, 1)).toEqual({
    units: 0.3,
    walletUnits: 0.1,
    valueUsd: 0.3,
  });
});

it('reads a yield-only holding at the stock token’s decimals when the wallet has none', () => {
  const product = yieldProduct({ shareAmount: 1, underlyingAmount: 1.5, valueUsd: 450 });
  expect(stockPosition(apple, undefined, product, 300)).toEqual({
    units: 1.5,
    walletUnits: 0,
    valueUsd: 450,
  });
});

it('reads held shares valued at $0 as a value not read: priced from the stock, else unknown', () => {
  const product = yieldProduct({ shareAmount: 1, underlyingAmount: 1, valueUsd: 0 });
  expect(stockPosition(apple, undefined, product, 300)).toEqual({
    units: 1,
    walletUnits: 0,
    valueUsd: 300,
  });
  expect(stockPosition(apple, undefined, product, undefined)).toEqual({
    units: 1,
    walletUnits: 0,
    valueUsd: undefined,
  });
});

it('matches by ticker, company, stock token or yield share, ignoring case', () => {
  for (const query of ['', 'aapl', 'Apple', 'aaplc', 'soAAPL']) {
    expect(matchesStock(apple, query)).toBe(true);
  }
  expect(matchesStock(apple, 'tesla')).toBe(false);
});
