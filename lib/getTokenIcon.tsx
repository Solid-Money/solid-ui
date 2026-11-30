import DefaultTokenIcon from '@/components/DefaultTokenIcon';
import StockTickerIcon from '@/components/StockTickerIcon';
import { G_DOLLAR_LOGO_URI } from '@/constants/gooddollar';
import { getStockVaultByShareSymbol, getStockVaultByStockSymbol } from '@/constants/stockVaults';
import { WALLET_DEPOSIT_TOKENS } from '@/constants/walletDepositTokens';

import { AssetPath, getAsset } from './assets';
import { TokenIcon } from './types';

import type { BtcYieldShareIcon as BtcYieldShareIconType } from '@/components/Earn/YieldIcon';

type GetTokenIconProps = {
  logoUrl?: string;
  tokenSymbol?: string;
  size?: number;
};

/**
 * Share tokens draw their own shape with see-through edges (the dot sits on the circle's
 * edge), hence `bare`: no placeholder fill or round clip in RenderTokenIcon.
 */
const SHARE_ICONS: Record<string, AssetPath> = {
  SOUSD: 'images/sousd-4x.png',
  SOETH: 'images/soeth-4x.png',
  SOFUSE: 'images/sofuse-4x.png',
  // EUR Yield's share: its on-chain symbol is SOEUR, the app's name for it soEURC.
  SOEUR: 'images/soeur-4x.png',
  SOEURC: 'images/soeur-4x.png',
};

const getTokenIcon = ({ logoUrl, tokenSymbol, size = 24 }: GetTokenIconProps): TokenIcon => {
  // soUSD, soETH, soFUSE and soEUR have canonical in-app marks: their product's mark with the
  // green live dot (Figma 28445:4885). External token metadata can return older logos, so
  // resolve them before the generic logoUrl override.
  const shareIcon = SHARE_ICONS[tokenSymbol?.toUpperCase() ?? ''];
  if (shareIcon) return { type: 'image', source: getAsset(shareIcon), bare: true };

  // BTC Yield's share has no PNG mark: the one Earn draws, with the live dot like the others.
  // Ahead of `logoUrl` for the same reason as the marks above.
  if (tokenSymbol?.toUpperCase() === 'SOBTC') {
    // Loaded here rather than imported: YieldIcon → PortfolioIcon imports this module, and a
    // top-level import would make the two depend on each other's load order.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { BtcYieldShareIcon } = require('@/components/Earn/YieldIcon') as {
      BtcYieldShareIcon: typeof BtcYieldShareIconType;
    };
    return { type: 'component', component: <BtcYieldShareIcon size={size} /> };
  }

  if (logoUrl) {
    return { type: 'image', source: { uri: logoUrl } };
  }

  // Fallback to default token icons based on symbol
  switch (tokenSymbol?.toUpperCase()) {
    case 'USDC':
    // Bridged USDC variants (e.g. USDC.e on Fuse/Arbitrum, used by the
    // borrow-and-deposit-to-card flow) share the USDC icon. Without this the
    // detail page fell back to the "U" placeholder.
    case 'USDC.E':
      return {
        type: 'image',
        source: getAsset('images/usdc-4x.png'),
      };
    case 'USDT':
    case 'USDT0':
      return {
        type: 'image',
        source: getAsset('images/usdt.png'),
      };
    case 'EURC':
    // TODO(soEURC): the share reuses the EURC mark until design supplies a soEURC icon.
    // SOEUR is the share's on-chain symbol, which wallet token lists show.
    case 'SOEURC':
    case 'SOEUR':
      return {
        type: 'image',
        source: getAsset('images/eurc.png'),
      };
    case 'WETH':
    case 'ETH':
      return {
        type: 'image',
        source: getAsset('images/eth.png'),
      };
    case 'BTC':
      return {
        type: 'image',
        source: getAsset('images/btc.png'),
      };
    case 'WBTC':
      return {
        type: 'image',
        source: getAsset('images/wbtc.png'),
      };
    case 'CBBTC':
      return {
        type: 'image',
        source: getAsset('images/cbbtc.png'),
      };
    case 'FUSE':
    case 'WFUSE':
      return {
        type: 'image',
        source: getAsset('images/wfuse.png'),
      };
    // Coinbase's wrapped ZEC, a Base collateral; the deposit list carries the mark as ZEC.
    case 'CBZEC':
      return {
        type: 'image',
        source: getAsset('images/zec.png'),
      };
    case 'G$':
      return {
        type: 'image',
        source: { uri: G_DOLLAR_LOGO_URI },
      };
    default: {
      // The rest of what the deposit screen takes (cbBTC, cbZEC, SOL, ...), with
      // the marks it draws them with, so a deposit looks the same once it lands.
      const depositToken = WALLET_DEPOSIT_TOKENS.find(
        token => token.symbol.toUpperCase() === tokenSymbol?.toUpperCase(),
      );
      if (depositToken) return { type: 'image', source: getAsset(depositToken.icon) };

      // A stock vault's share (soAAPL) or stock token (AAPLc) without a logo of its own.
      const stock =
        getStockVaultByShareSymbol(tokenSymbol) ?? getStockVaultByStockSymbol(tokenSymbol);
      if (stock) {
        return {
          type: 'component',
          component: <StockTickerIcon size={size} ticker={stock.ticker} />,
        };
      }

      return {
        type: 'component',
        component: <DefaultTokenIcon size={size} symbol={tokenSymbol || 'T'} />,
      };
    }
  }
};

export default getTokenIcon;
