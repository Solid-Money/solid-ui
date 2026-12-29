import { hasCoinGeckoPrice } from '@/lib/priceAttribution';

describe('hasCoinGeckoPrice', () => {
  it('is false for tokens priced by another source', () => {
    expect(hasCoinGeckoPrice([{ quoteRate: 1 }, { quoteRate: 0.9993 }])).toBe(false);
  });

  it('is true as soon as one token is shown at a CoinGecko price', () => {
    expect(hasCoinGeckoPrice([{ quoteRate: 1 }, { quoteRate: 2, priceSource: 'coingecko' }])).toBe(
      true,
    );
  });

  it('ignores a CoinGecko-marked token with no price to show', () => {
    expect(hasCoinGeckoPrice([{ quoteRate: 0, priceSource: 'coingecko' }])).toBe(false);
    expect(hasCoinGeckoPrice([{ priceSource: 'coingecko' }])).toBe(false);
  });

  it('is false for an empty list and skips missing tokens', () => {
    expect(hasCoinGeckoPrice([])).toBe(false);
    expect(hasCoinGeckoPrice([undefined])).toBe(false);
  });
});
