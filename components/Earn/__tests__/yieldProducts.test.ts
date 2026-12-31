import {
  formatShareRate,
  formatYieldAmount,
  formatYieldUsd,
  openYieldProduct,
  YIELD_PRODUCT_ORDER,
  yieldProductName,
} from '@/components/Earn/yieldProducts';
import { STOCK_VAULTS } from '@/constants/stockVaults';
import { isSoBtcConfigured } from '@/lib/soBtc';
import { VaultType } from '@/lib/types';

jest.mock('@/lib/wagmi', () => ({}));

describe('yield products', () => {
  // BTC Yield sits between ETH and FUSE, and only in a build with both soBTC deployments.
  it('names each product, never its share token', () => {
    expect(YIELD_PRODUCT_ORDER.map(yieldProductName)).toEqual([
      'USD Yield',
      'ETH Yield',
      ...(isSoBtcConfigured ? ['BTC Yield'] : []),
      'FUSE Yield',
      ...STOCK_VAULTS.map(({ ticker }) => `${ticker} Yield`),
    ]);
  });

  it('prices a soBTC share to eight places, in BTC', () => {
    expect(yieldProductName(VaultType.BTC)).toBe('BTC Yield');
    expect(formatShareRate(VaultType.BTC, 1.0001)).toBe('1 soBTC = 1.00010000 BTC');
  });

  it('prices a share in what the product is worth in', () => {
    expect(formatShareRate(VaultType.USDC, 1.083021)).toBe('1 soUSD = $1.0830');
    expect(formatShareRate(VaultType.ETH, 1.0123)).toBe('1 soETH = 1.0123 ETH');
    expect(formatShareRate(VaultType.FUSE, 1.2)).toBe('1 soFUSE = 1.2000 FUSE');
  });

  it('shows no rate rather than a made-up one', () => {
    expect(formatShareRate(VaultType.USDC, undefined)).toBeUndefined();
    expect(formatShareRate(VaultType.USDC, 0)).toBeUndefined();
    expect(formatShareRate(VaultType.USDC, Number.NaN)).toBeUndefined();
  });

  it('opens the product page for its vault', () => {
    expect(openYieldProduct(VaultType.ETH)).toEqual({
      pathname: '/savings',
      params: { vault: 'eth' },
    });
    // A stock vault opens the stock's own page, its token and yield together.
    expect(openYieldProduct(VaultType.AAPL)).toBe('/earn/stocks/AAPL');
  });

  it('writes dollars to the cent, even under a dollar', () => {
    expect(formatYieldUsd(0.1)).toBe('$0.10');
    expect(formatYieldUsd(9.244)).toBe('$9.24');
    expect(formatYieldUsd(2560)).toBe('$2,560.00');
    expect(formatYieldUsd(0.004)).toBe('<$0.01');
    expect(formatYieldUsd(0)).toBe('$0.00');
    expect(formatYieldUsd(undefined)).toBe('—');
  });

  // EUR Yield is held and shown in euros: its figures never take a dollar sign.
  it('names and prices EUR Yield in euros', () => {
    expect(yieldProductName(VaultType.EUR)).toBe('EUR Yield');
    expect(YIELD_PRODUCT_ORDER).not.toContain(VaultType.EUR);
    expect(formatShareRate(VaultType.EUR, 1)).toBe('1 soEURC = 1.0000 EURC');
    expect(formatYieldAmount(2560, VaultType.EUR)).toBe('€2,560.00');
    expect(formatYieldAmount(0.004, VaultType.EUR)).toBe('<€0.01');
    expect(formatYieldAmount(undefined, VaultType.EUR)).toBe('—');
    expect(formatYieldAmount(9.244, VaultType.USDC)).toBe('$9.24');
  });
});
