import { stockPosition } from '@/components/Earn/stockHoldings';
import { STOCK_VAULTS } from '@/constants/stockVaults';
import { VaultType } from '@/lib/types';

import type { EarnProduct } from '@/components/Earn/EarnView';

const apple = STOCK_VAULTS[0];
const wallet = (units: string) => ({
  stock: apple,
  balance: BigInt(Math.round(Number(units) * 1e8)),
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
  expect(stockPosition(wallet('0'), yieldProduct(), 300)).toBeUndefined();
  expect(stockPosition(undefined, undefined, 300)).toBeUndefined();
});

it('values what is in the wallet at the stock price', () => {
  expect(stockPosition(wallet('0.5'), undefined, 300)).toEqual({ units: 0.5, valueUsd: 150 });
});

it('adds the yield at its own value, in the stock tokens it redeems for', () => {
  const product = yieldProduct({ shareAmount: 1, underlyingAmount: 1.02, valueUsd: 306 });
  expect(stockPosition(wallet('0.5'), product, 300)).toEqual({ units: 1.52, valueUsd: 456 });
});

it('values the yield at the stock price when the vault has no value of its own', () => {
  const product = yieldProduct({ shareAmount: 1, underlyingAmount: 1.02, valueUsd: undefined });
  expect(stockPosition(undefined, product, 300)?.valueUsd).toBeCloseTo(306);
});

it('counts a share as one stock token while its redemption is not read', () => {
  const product = yieldProduct({ shareAmount: 2, valueUsd: undefined });
  expect(stockPosition(undefined, product, 10)).toEqual({ units: 2, valueUsd: 20 });
});

it('still lists a holding with no price, but never values it at $0', () => {
  expect(stockPosition(wallet('0.5'), undefined, undefined)).toEqual({
    units: 0.5,
    valueUsd: undefined,
  });
});
