import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Href, router } from 'expo-router';
import { Address, formatUnits } from 'viem';
import { base } from 'viem/chains';

import { stockPosition } from '@/components/Earn/stockHoldings';
import { useStockProducts } from '@/components/Earn/useStockProducts';
import { yieldManagementPath } from '@/components/Earn/yieldProducts';
import HeaderHelpButton from '@/components/Navbar/HeaderHelpButton';
import PageLayout from '@/components/PageLayout';
import SavingsHelpModal from '@/components/Savings/NewSavings/SavingsHelpModal';
import YieldHowItWorksSheet from '@/components/Savings/NewSavings/YieldHowItWorksSheet';
import SendModal from '@/components/Send/SendModal';
import {
  StocksTurnOnProvider,
  useRequireStocks,
} from '@/components/Stocks/TurnOn/StocksTurnOnProvider';
import { Text } from '@/components/ui/text';
import { STOCK_ABOUT } from '@/constants/stockAbout';
import { type StockVault } from '@/constants/stockVaults';
import { useActivity } from '@/hooks/useActivity';
import { useScreenSettled } from '@/hooks/useScreenSettled';
import { useStockChart, useStockMarkets } from '@/hooks/useStockMarket';
import { useStockPrices } from '@/hooks/useStockPrices';
import { useStockVaultHoldings } from '@/hooks/useStockVaultHoldings';
import { isVaultOffered, useStockVaultsAccess } from '@/hooks/useStockVaultsAccess';
import { useStockVaultTransactions } from '@/hooks/useStockVaultTransactions';
import useUser from '@/hooks/useUser';
import { useWalletTokens } from '@/hooks/useWalletTokens';
import { openBuyStock, openSellStock } from '@/lib/buyStock';
import { coinAssetPath } from '@/lib/portfolio';
import { cn } from '@/lib/utils';

import { formatCompactUsd, formatStockUsd } from './format';
import StartEarningSheet from './StartEarningSheet';
import {
  StockAboutCard,
  StockActivityCard,
  StockEarnBanner,
  StockHero,
  StockHowItWorksCard,
  StockPositionCard,
  StockStatsCard,
  StockTokensCard,
} from './StockCards';
import {
  activityTimeMs,
  stockActivityRows,
  stockCostBasis,
  stockUnrealizedReturn,
  stockYieldEarned,
} from './stockPosition';
import StockPriceChart from './StockPriceChart';

/** Recent activity rows on the page; the rest are in Activity. */
const ACTIVITY_ROWS = 5;
/** A year of daily points: the 1Y chart covers a 52-week range only when it reaches back that far. */
const YEAR_MS = 360 * 24 * 60 * 60 * 1000;

/**
 * Stock detail (Figma 32839:1672), including the position and the tokens that make it up.
 *
 * It asks for the Stocks consent as it opens while the Safe is not on the v3 core, whichever row
 * led here (Earn, all stocks, Assets, a link), and again on Buy. "Not now" leaves the page usable:
 * Sell, Send and the yield never ask. The open prompt waits until the page is on top and its
 * transition in has ended, so it never presents mid-push or over a screen opened from here.
 */
export default function StockScreen({ stock }: { stock: StockVault }) {
  const isSettled = useScreenSettled();
  return (
    <StocksTurnOnProvider
      promptOnOpen={isSettled ? { source: 'stock_page', continueLabel: 'Done' } : undefined}
    >
      <StockScreenContent stock={stock} />
    </StocksTurnOnProvider>
  );
}

function StockScreenContent({ stock }: { stock: StockVault }) {
  const requireStocks = useRequireStocks();
  const [helpSheet, setHelpSheet] = useState<'stocks' | 'yield' | null>(null);
  const [isStartOpen, setIsStartOpen] = useState(false);
  const { user } = useUser();
  const { products, stockTokens, isLoading } = useStockProducts();
  const { data: quotes } = useStockPrices();
  const { data: markets } = useStockMarkets();
  const { data: yearPoints } = useStockChart(stock.ticker, '1Y');
  const { data: vaultHoldings } = useStockVaultHoldings();
  const { data: transactions } = useStockVaultTransactions(
    user?.safeAddress as Address | undefined,
  );
  const { activities } = useActivity();
  const { tokens: walletTokens } = useWalletTokens();
  const { isEnabled: isStockVaultsEnabled } = useStockVaultsAccess();
  // More goes into the yield only where it is offered; shares already in it stay reachable.
  const isOffered = isVaultOffered(stock.type, isStockVaultsEnabled);

  const product = products.find(candidate => candidate.type === stock.type);
  const vaultHolding = vaultHoldings?.[stock.type];
  const token = stockTokens.find(candidate => candidate.stock.type === stock.type);
  const quote = quotes?.[stock.type];
  const market = markets?.[stock.ticker];
  // The stock token as the wallet holds it, for Send: only what is outside the yield moves.
  const walletToken = walletTokens?.find(
    candidate =>
      candidate.chainId === base.id &&
      candidate.contractAddress.toLowerCase() === stock.stockToken.address.toLowerCase(),
  );
  const walletShareToken = walletTokens?.find(
    candidate =>
      candidate.chainId === base.id &&
      candidate.contractAddress.toLowerCase() === stock.vault.toLowerCase(),
  );

  const notEarning = token ? Number(formatUnits(token.balance, token.decimals)) : 0;
  const earning = product?.underlyingAmount ?? 0;
  const total = notEarning + earning;
  // A stock has a yield to offer when its vault is offered and pays something. One with
  // shares already in its yield keeps the earning row, so they can be withdrawn.
  const hasYield = product !== undefined;
  // Its rate once known: 0 for a yield too new to have a rate history, which still reads
  // "0.0% APY" rather than "No yield".
  const apy = product && !product.isApyLoading ? (product.apy ?? 0) : undefined;
  const canStart = isOffered && apy !== undefined && Number.isFinite(apy);
  const shareAmount = product?.shareAmount ?? vaultHolding?.shares ?? 0;
  const stockValueUsd = quote?.priceUsd === undefined ? undefined : notEarning * quote.priceUsd;
  const shareValueUsd =
    product?.valueUsd ?? (vaultHolding?.shares === shareAmount ? vaultHolding.valueUsd : undefined);

  const events = useMemo(() => activities ?? [], [activities]);
  const costBasis = useMemo(() => stockCostBasis(stock, events), [stock, events]);
  const position = stockPosition(stock, token, product, quote?.priceUsd);
  const unrealizedReturn = stockUnrealizedReturn(costBasis, position?.units ?? 0, quote?.priceUsd);
  const activityRows = useMemo(
    () => stockActivityRows(stock, events).slice(0, ACTIVITY_ROWS),
    [stock, events],
  );
  const yieldEarned = stockYieldEarned(stock, earning, transactions);

  const stats: { label: string; value: string }[] = [];
  if (yearPoints && yearPoints.length > 1) {
    const prices = yearPoints.map(([, price]) => price);
    const coversYear = yearPoints[yearPoints.length - 1][0] - yearPoints[0][0] >= YEAR_MS;
    stats.push({
      label: coversYear ? '52-week range' : 'Range since listing',
      value: `${formatStockUsd(Math.min(...prices))} – ${formatStockUsd(Math.max(...prices))}`,
    });
  }
  if (market?.low24hUsd && market.high24hUsd) {
    stats.push({
      label: 'Range today',
      value: `${formatStockUsd(market.low24hUsd)} – ${formatStockUsd(market.high24hUsd)}`,
    });
  }
  if (market?.volume24hUsd) {
    stats.push({ label: 'Volume today', value: formatCompactUsd(market.volume24hUsd) });
  }

  const openEarning = () => router.push(yieldManagementPath(stock.type));
  const openShares = () =>
    walletShareToken ? router.push(coinAssetPath(walletShareToken) as Href) : openEarning();
  // Sell swaps the stock tokens in the wallet; shares earning are withdrawn from the
  // yield first, so with none in the wallet Sell opens the yield.
  const handleSell = () => (notEarning > 0 ? openSellStock(stock) : openEarning());

  return (
    <PageLayout
      mobileTitle={null}
      mobileHeaderLeftAction="back"
      mobileHeaderRightAction="help"
      onMobileHeaderHelpPress={() => setHelpSheet('stocks')}
      desktopHeaderRightAction={
        <HeaderHelpButton
          accessibilityLabel="How stocks work"
          onPress={() => setHelpSheet('stocks')}
        />
      }
      additionalContent={
        <>
          <SavingsHelpModal isOpen={helpSheet === 'stocks'} onClose={() => setHelpSheet(null)} />
          {helpSheet === 'yield' ? (
            <YieldHowItWorksSheet
              vaultType={stock.type}
              isOpen
              onClose={() => setHelpSheet(null)}
            />
          ) : null}
          {canStart ? (
            <StartEarningSheet
              stock={stock}
              isOpen={isStartOpen}
              onClose={() => setIsStartOpen(false)}
              apy={apy}
              priceUsd={quote?.priceUsd}
            />
          ) : null}
        </>
      }
    >
      <View className="mx-auto mt-4 w-full max-w-[419px] gap-4 px-4 pb-[140px] web:md:max-w-[40rem]">
        <StockHero
          stock={stock}
          priceUsd={quote?.priceUsd}
          changeUsd={quote?.changeUsd}
          changePercent={quote?.changePercent}
          hasYield={hasYield}
          apy={apy}
          isApyLoading={!!product?.isApyLoading}
        />

        <StockPriceChart ticker={stock.ticker} />

        <View className="flex-row gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Buy ${stock.displayName}`}
            onPress={() =>
              requireStocks({
                source: 'stock_page',
                continueLabel: `Buy ${stock.displayName}`,
                action: () => openBuyStock(stock),
              })
            }
            className="h-[52px] flex-1 items-center justify-center rounded-full bg-white active:opacity-80"
          >
            <Text className="text-[16px] font-semibold leading-5 text-black">Buy</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sell ${stock.displayName}`}
            accessibilityState={{ disabled: total <= 0 }}
            disabled={total <= 0}
            onPress={handleSell}
            className={cn(
              'h-[52px] flex-1 items-center justify-center rounded-full bg-[#1C1C1C] active:bg-white/10',
              total <= 0 && 'opacity-40',
            )}
          >
            <Text className="text-[16px] font-semibold leading-5 text-white">Sell</Text>
          </Pressable>
          {walletToken && notEarning > 0 ? (
            <SendModal
              token={walletToken}
              trigger={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Send ${stock.stockToken.symbol}`}
                  className="h-[52px] flex-1 items-center justify-center rounded-full bg-[#1C1C1C] active:bg-white/10"
                >
                  <Text className="text-[16px] font-semibold leading-5 text-white">Send</Text>
                </Pressable>
              }
            />
          ) : (
            // Shares earning in the yield can't be sent until they are withdrawn.
            <View
              accessibilityRole="button"
              accessibilityLabel={`Send ${stock.stockToken.symbol}`}
              accessibilityState={{ disabled: true }}
              className="h-[52px] flex-1 items-center justify-center rounded-full bg-[#1C1C1C] opacity-40"
            >
              <Text className="text-[16px] font-semibold leading-5 text-white">Send</Text>
            </View>
          )}
        </View>

        {canStart && notEarning > 0 ? (
          <StockEarnBanner
            stock={stock}
            apy={apy}
            amount={notEarning}
            priceUsd={quote?.priceUsd}
            onPress={() => setIsStartOpen(true)}
          />
        ) : null}

        {!isLoading && total > 0 ? (
          <StockPositionCard
            stock={stock}
            figures={{
              notEarning,
              earning,
              priceUsd: quote?.priceUsd,
              changeUsd: quote?.changeUsd,
              yieldEarned,
              costBasis,
              unrealizedReturn,
              hasYield,
            }}
          />
        ) : null}

        {!isLoading ? (
          <StockTokensCard
            stock={stock}
            stockAmount={notEarning}
            stockValueUsd={stockValueUsd}
            shareAmount={shareAmount}
            shareValueUsd={shareValueUsd}
            apy={apy}
            exchangeRate={vaultHolding?.rate}
            onOpenStock={
              walletToken ? () => router.push(coinAssetPath(walletToken) as Href) : undefined
            }
            onOpenShares={openShares}
          />
        ) : null}

        <StockHowItWorksCard
          onPress={() => setHelpSheet(isOffered || shareAmount > 0 ? 'yield' : 'stocks')}
        />

        <StockStatsCard rows={stats} />

        <StockAboutCard name={stock.displayName} text={STOCK_ABOUT[stock.ticker]} />

        <StockActivityCard
          stock={stock}
          rows={activityRows}
          priceUsd={quote?.priceUsd}
          timeOf={row => activityTimeMs(row.event)}
          onOpen={row => router.push(`/activity/${row.event.clientTxId}` as Href)}
        />

        <Text className="px-4 text-center text-[13px] leading-[18px] text-white/40">
          {hasYield
            ? 'APY is after fees and changes with the market. It is not guaranteed. Stock prices can go up or down.'
            : 'Stock prices can go up or down.'}
        </Text>
      </View>
    </PageLayout>
  );
}
