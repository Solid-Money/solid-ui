import getTokenIcon from '@/lib/getTokenIcon';

jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => ({ asset: path }) }));
jest.mock('@/components/DefaultTokenIcon', () => 'DefaultTokenIcon');
jest.mock('@/components/StockTickerIcon', () => 'StockTickerIcon');
jest.mock('@/constants/gooddollar', () => ({ G_DOLLAR_LOGO_URI: 'g-dollar' }));
jest.mock('@/components/Earn/YieldIcon', () => ({ BtcYieldShareIcon: 'BtcYieldShareIcon' }));

describe('getTokenIcon', () => {
  it('draws each share token with its own mark, unclipped, whatever logo it carries', () => {
    expect(getTokenIcon({ tokenSymbol: 'soUSD', logoUrl: 'https://old/logo.png' })).toEqual({
      type: 'image',
      source: { asset: 'images/sousd-4x.png' },
      bare: true,
    });
    expect(getTokenIcon({ tokenSymbol: 'SoUSD' }).bare).toBe(true);
    expect(getTokenIcon({ tokenSymbol: 'soETH', logoUrl: 'https://old/eth.png' }).source).toEqual({
      asset: 'images/soeth-4x.png',
    });
    expect(getTokenIcon({ tokenSymbol: 'soFUSE' }).source).toEqual({
      asset: 'images/sofuse-4x.png',
    });
  });

  it('draws soBTC with the BTC Yield mark Earn uses, whatever logo it carries', () => {
    for (const logoUrl of [undefined, 'https://old/btc.png']) {
      const icon = getTokenIcon({ tokenSymbol: 'soBTC', logoUrl, size: 28 });
      expect(icon.type).toBe('component');
      expect(icon.component).toEqual(
        expect.objectContaining({ type: 'BtcYieldShareIcon', props: { size: 28 } }),
      );
    }
  });

  it('draws soEUR with the EUR Yield share mark, not the EURC coin, under either symbol', () => {
    for (const tokenSymbol of ['soEUR', 'soEURC', 'SOEUR']) {
      expect(getTokenIcon({ tokenSymbol })).toEqual({
        type: 'image',
        source: { asset: 'images/soeur-4x.png' },
        bare: true,
      });
    }
    expect(getTokenIcon({ tokenSymbol: 'EURC' }).source).toEqual({ asset: 'images/eurc.png' });
  });

  // A stock vault's share is drawn as its ticker, like its yield; the stock token as the
  // company's bundled logo, so the two never look alike, unless it carries a logo of its own.
  it('draws a stock vault share as its ticker and the stock token as its logo', () => {
    type StockIcon = { component: { props: { ticker: string; logo: boolean } } };
    for (const tokenSymbol of ['soAAPL', 'SOAAPL']) {
      const icon = getTokenIcon({ tokenSymbol });
      expect(icon.type).toBe('component');
      expect((icon as StockIcon).component.props).toMatchObject({ ticker: 'AAPL', logo: false });
    }
    const token = getTokenIcon({ tokenSymbol: 'AAPLc' });
    expect((token as StockIcon).component.props).toMatchObject({ ticker: 'AAPL', logo: true });
    expect(getTokenIcon({ tokenSymbol: 'GOOGLc', logoUrl: 'https://logo/googl.png' })).toEqual({
      type: 'image',
      source: { uri: 'https://logo/googl.png' },
    });
  });

  it('keeps other coins as round logos', () => {
    expect(getTokenIcon({ tokenSymbol: 'USDC' }).bare).toBeUndefined();
    expect(getTokenIcon({ tokenSymbol: 'ETH' }).bare).toBeUndefined();
    expect(getTokenIcon({ tokenSymbol: 'FUSE' }).bare).toBeUndefined();
  });
});
