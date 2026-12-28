import { useMemo } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { zeroAddress } from 'viem';
import { base } from 'viem/chains';

import ActivityTransactions from '@/components/Activity/ActivityTransactions';
import CoinActionPills from '@/components/Coin/CoinActionPills';
import CoinBackButton from '@/components/Coin/CoinBackButton';
import CoinBalanceBreakdown from '@/components/Coin/CoinBalanceBreakdown';
import CoinEarnBanner from '@/components/Coin/CoinEarnBanner';
import CoinEarnLink from '@/components/Coin/CoinEarnLink';
import CoinSummary from '@/components/Coin/CoinSummary';
import CoinGeckoAttribution from '@/components/CoinGeckoAttribution';
import PageLayout from '@/components/PageLayout';
import StockPriceChart from '@/components/Stocks/StockPage/StockPriceChart';
import { Text } from '@/components/ui/text';
import { getStockVaultByStockAddress } from '@/constants/stockVaults';
import { useCoinBreakdown, useCoinFamily } from '@/hooks/useCoinBreakdown';
import { useCrossChainSendConfig } from '@/hooks/useCrossChainSendConfig';
import { useWalletTokens } from '@/hooks/useWalletTokens';
import { hasCoinGeckoPrice } from '@/lib/priceAttribution';
import { TokenBalance } from '@/lib/types';
import { eclipseAddress } from '@/lib/utils';
import { isCrossChainSendToken } from '@/lib/utils/cross-chain-send';
import { getEarningTokenVault, getTokenVault } from '@/lib/vaults';

function normalizeCoinAddress(contractAddress: string): string {
  const lower = contractAddress?.toLowerCase() ?? '';
  if (!lower || lower === 'native' || lower === '0x0') return zeroAddress;
  if (lower === zeroAddress.toLowerCase()) return zeroAddress;
  return contractAddress;
}

/**
 * Token detail screen. One layout at every width — desktop is the redesigned
 * screen, stretched inside the sidebar shell.
 *
 * The redesign has no price chart, so the CoinGecko history request, the
 * selected-price store state and the chart-only header (time selector, area chart,
 * balance-breakdown column) are all gone with the desktop layout that used them.
 * A stock token (AAPLc) is the exception: it shows the stock page's price chart.
 * `CoinSummary` carries the back button, which is why no navbar is rendered here.
 */
export default function Coin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [chainId, rawContractAddress] = id.split('-');
  const contractAddress = useMemo(
    () => normalizeCoinAddress(rawContractAddress ?? ''),
    [rawContractAddress],
  );
  const { tokens, isLoading } = useWalletTokens();

  const token = useMemo(() => {
    return tokens.find(
      (t: TokenBalance) =>
        t.chainId === Number(chainId) &&
        (t.contractAddress?.toLowerCase() ?? '') === (contractAddress?.toLowerCase() ?? ''),
    );
  }, [tokens, chainId, contractAddress]);

  const tokenVault = useMemo(() => getTokenVault(token), [token]);
  // soUSD / soETH / soFUSE get the product's header and link. Matched by contract, production
  // shares included, so a development build still shows a real soUSD as a share.
  const shareVault = useMemo(() => getEarningTokenVault(token), [token]);
  const breakdown = useCoinBreakdown(token);
  const stock = useMemo(
    () =>
      token?.chainId === base.id ? getStockVaultByStockAddress(token.contractAddress) : undefined,
    [token],
  );
  // A coin page covers the coin on every chain, but only its Fuse USDC.e / USDT
  // balance can be bridged. When the coin has one, Send starts there (the
  // bridge flow), whichever chain the page was opened from; its token picker
  // still reaches the other chains through the regular send.
  // Only when the bridge is on: otherwise Send keeps the page's own token, as before.
  const family = useCoinFamily(token);
  const fuseLeg = useMemo(() => family.find(isCrossChainSendToken), [family]);
  const { config: crossChainConfig } = useCrossChainSendConfig({ enabled: !!fuseLeg });
  const sendToken = fuseLeg && crossChainConfig?.enabled ? fuseLeg : token;

  const headerContent = useMemo(
    () => (
      <View className="gap-6 pt-6">
        <CoinSummary token={token} breakdown={breakdown} shareVault={shareVault} />

        {stock ? <StockPriceChart ticker={stock.ticker} /> : null}

        <CoinActionPills tokenVault={tokenVault} token={sendToken} />

        {shareVault ? (
          <CoinEarnLink shareVault={shareVault} />
        ) : (
          <CoinEarnBanner token={token} tokens={tokens} />
        )}

        <CoinBalanceBreakdown breakdown={breakdown} isShare={!!shareVault} />

        {token?.contractTickerSymbol && (
          <Text className="text-[16px] leading-5 text-white/50">Recent activity</Text>
        )}
      </View>
    ),
    [token, tokens, breakdown, tokenVault, shareVault, sendToken, stock],
  );

  // CoinGecko's attribution, at the bottom of the page and only when something on it is
  // CoinGecko's: a stock token's price chart, or a balance whose price fell back to CoinGecko.
  // Most coins (USDT, USDC…) are priced by Alchemy and show none.
  const showCoinGecko = !!stock || hasCoinGeckoPrice([token, ...family]);
  const footerContent = useMemo(
    () => (showCoinGecko ? <CoinGeckoAttribution /> : undefined),
    [showCoinGecko],
  );

  return (
    <PageLayout desktopOnly isLoading={isLoading} scrollable={false}>
      {!token && !isLoading ? (
        <View className="mx-auto w-full max-w-7xl gap-8 px-4 py-8 md:gap-16 md:py-12">
          <CoinBackButton title={`Coin ${eclipseAddress(contractAddress)} not found`} />
        </View>
      ) : (
        <View className="mx-auto w-full max-w-7xl flex-1 px-4">
          <ActivityTransactions
            symbol={token?.contractTickerSymbol}
            showTimestamp={false}
            listHeaderComponent={headerContent}
            listFooterComponent={footerContent}
            compactFirstHeader
          />
        </View>
      )}
    </PageLayout>
  );
}
