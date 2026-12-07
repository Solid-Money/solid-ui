import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { ArrowDown, ArrowUp, Minus, Plus, TrendingUp } from 'lucide-react-native';

import EarnBanner from '@/components/Coin/EarnBanner';
import { ApyTag } from '@/components/Earn/EarnChips';
import { formatShareRate, formatYieldUsd, yieldProductName } from '@/components/Earn/yieldProducts';
import StockTickerIcon from '@/components/StockTickerIcon';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { type StockVault } from '@/constants/stockVaults';
import { formatApyPercent } from '@/lib/displayApy';
import { cn } from '@/lib/utils';

import {
  formatCompactUsd,
  formatShares,
  formatSignedPercent,
  formatSignedUsd,
  formatStockUsd,
} from './format';
import { type StockActivityKind, type StockActivityRow } from './stockPosition';

const GREEN = '#94F27F';
const RED = '#FF7B72';

export const CardDivider = ({ vertical = false }: { vertical?: boolean }) =>
  vertical ? (
    <View className="w-px self-stretch bg-white/[0.08]" />
  ) : (
    <View className="h-px bg-white/[0.08]" />
  );

/** A section's grey heading over its card: "Stats", "About Apple", "Recent activity". */
export const SectionTitle = ({ children }: { children: string }) => (
  <Text className="text-[16px] leading-5 text-white/50">{children}</Text>
);

/* ------------------------------------------------------------------ Hero */

/**
 * Figma 32604:1135: the stock's ticker badge and name (with its APY when it has a yield), its
 * price, and the last 24 hours' change.
 */
export const StockHero = ({
  stock,
  priceUsd,
  changeUsd,
  changePercent,
  hasYield,
  apy,
  isApyLoading,
}: {
  stock: StockVault;
  priceUsd: number | undefined;
  changeUsd: number | undefined;
  changePercent: number | undefined;
  /** Whether the stock has a yield version: the APY tag. */
  hasYield: boolean;
  /** Its rate; 0 shows as "0.0% APY". */
  apy: number | undefined;
  isApyLoading: boolean;
}) => {
  const priceLabel = formatStockUsd(priceUsd);
  const down = (changePercent ?? 0) < 0;
  return (
    <View className="items-center gap-2 py-1">
      <View className="flex-row items-center gap-2">
        <StockTickerIcon ticker={stock.ticker} size={32} />
        <Text className="text-[16px] font-medium leading-5 text-white/70">{stock.displayName}</Text>
        {hasYield ? <ApyTag apy={apy} isLoading={isApyLoading} emptyLabel="0.0% APY" /> : null}
      </View>
      {priceUsd === undefined ? (
        <Skeleton className="h-[54px] w-[180px] rounded-xl bg-white/10" />
      ) : (
        <Text
          className="text-[45px] font-semibold leading-[54px] text-white"
          accessibilityLabel={priceLabel}
        >
          {priceLabel}
        </Text>
      )}
      {changePercent !== undefined && changeUsd !== undefined ? (
        <View
          className={cn(
            'rounded-full px-[11px] py-[5px]',
            down ? 'bg-[#FF7B72]/15' : 'bg-[#94F27F]/15',
          )}
        >
          <Text className="text-[16px] leading-5" style={{ color: down ? RED : GREEN }}>
            {`${formatSignedUsd(changeUsd)} (${formatSignedPercent(changePercent).replace(/^[+−]/, '')}) today`}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

/* -------------------------------------------------------------- Position */

type Stat = { label: string; value: string; sub?: string; valueColor?: string; subColor?: string };

const StatCell = ({ stat }: { stat: Stat }) => (
  <View className="min-w-0 flex-1 gap-1 p-4">
    <Text className="text-[14px] leading-[18px] text-white/70" numberOfLines={1}>
      {stat.label}
    </Text>
    <Text
      className="text-[22px] font-semibold leading-[28px] text-white"
      style={stat.valueColor ? { color: stat.valueColor } : undefined}
      numberOfLines={1}
    >
      {stat.value}
    </Text>
    {stat.sub ? (
      <Text
        className="text-[13px] leading-[17px] text-white/50"
        style={stat.subColor ? { color: stat.subColor } : undefined}
        numberOfLines={1}
      >
        {stat.sub}
      </Text>
    ) : null}
  </View>
);

export type StockPositionFigures = {
  /** Stock tokens in the wallet, not earning. */
  notEarning: number;
  /** Stock tokens the yield's shares redeem for. */
  earning: number;
  priceUsd: number | undefined;
  /** Change per share over the last 24 hours. */
  changeUsd: number | undefined;
  /** Stock tokens paid as yield so far; undefined when it can't be worked out. */
  yieldEarned: number | undefined;
  /** The average price of the buys paid in dollars, and how many there were. */
  costBasis: { averagePrice: number; units: number; buys: number } | undefined;
  /** Whether the stock has a yield. */
  hasYield: boolean;
};

/**
 * Figma 32839:1721, "Your position": the total shares, with a breakdown when the user
 * holds both earning and non-earning shares, followed by value and available stats.
 */
export const StockPositionCard = ({
  stock,
  figures,
}: {
  stock: StockVault;
  figures: StockPositionFigures;
}) => {
  const { notEarning, earning, priceUsd, changeUsd, yieldEarned, costBasis, hasYield } = figures;
  const total = notEarning + earning;
  const unit = stock.ticker;
  const value = priceUsd !== undefined ? total * priceUsd : undefined;
  const today = changeUsd !== undefined ? total * changeUsd : undefined;

  const stats: Stat[] = [
    {
      label: 'Value',
      value: formatStockUsd(value),
      sub: today !== undefined ? `${formatSignedUsd(today)} today` : undefined,
      subColor: today === undefined ? undefined : today < 0 ? RED : GREEN,
    },
  ];
  if (costBasis && priceUsd !== undefined) {
    // On the shares bought and still held: a received share has no price paid.
    const held = Math.min(costBasis.units, total);
    const gain = held * (priceUsd - costBasis.averagePrice);
    const percent = (priceUsd / costBasis.averagePrice - 1) * 100;
    stats.push({
      label: 'Total return',
      value: formatSignedUsd(gain),
      valueColor: gain < 0 ? RED : GREEN,
      sub: `${formatSignedPercent(percent, 1)} on what you bought`,
    });
  }
  if (yieldEarned !== undefined && hasYield) {
    stats.push({
      label: 'Yield earned',
      value: `+${formatShares(yieldEarned)} ${unit}`,
      sub: priceUsd !== undefined ? `About ${formatStockUsd(yieldEarned * priceUsd)}` : undefined,
    });
  }
  if (costBasis) {
    stats.push({
      label: 'Average price',
      value: formatStockUsd(costBasis.averagePrice),
      sub: `From ${costBasis.buys} ${costBasis.buys === 1 ? 'buy' : 'buys'}`,
    });
  }
  const rows: Stat[][] = [];
  for (let i = 0; i < stats.length; i += 2) rows.push(stats.slice(i, i + 2));

  const showSplit = hasYield && earning > 0 && notEarning > 0;
  return (
    <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
      <View className="flex-row items-center justify-between px-4 py-[18px]">
        <Text className="text-[16px] font-medium leading-5 text-white">Your position</Text>
        <Text className="text-[14px] leading-[18px] text-white/60">{`${formatShares(total)} ${unit}`}</Text>
      </View>
      <CardDivider />
      {showSplit ? (
        <>
          <View className="gap-[10px] px-4 pb-4 pt-[14px]">
            <View className="h-[6px] flex-row gap-[3px]">
              <View
                className="h-full rounded-[3px] bg-[#94F27F]"
                style={{ flex: earning / total }}
              />
              <View
                className="h-full rounded-[3px] bg-white/20"
                style={{ flex: notEarning / total }}
              />
            </View>
            <View className="flex-row flex-wrap gap-x-[18px] gap-y-1">
              <LegendItem color={GREEN} label={`Earning ${formatShares(earning)} ${unit}`} />
              <LegendItem
                color="rgba(255,255,255,0.2)"
                label={`Not earning ${formatShares(notEarning)} ${unit}`}
              />
            </View>
          </View>
          <CardDivider />
        </>
      ) : null}
      {rows.map((row, index) => (
        <View key={index}>
          {index > 0 ? <CardDivider /> : null}
          <View className="flex-row">
            <StatCell stat={row[0]} />
            {row[1] ? (
              <>
                <CardDivider vertical />
                <StatCell stat={row[1]} />
              </>
            ) : (
              <View className="flex-1" />
            )}
          </View>
        </View>
      ))}
    </View>
  );
};

const LegendItem = ({ color, label }: { color: string; label: string }) => (
  <View className="flex-row items-center gap-[6px]">
    <View className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
    <Text className="text-[13px] leading-[17px] text-white/70">{label}</Text>
  </View>
);

/* ----------------------------------------------------------- Yield & tokens */

const liveDot = require('@/assets/images/stock-detail/live-dot.svg');
const yieldChevron = require('@/assets/images/stock-detail/yield-chevron.svg');
const stockChevron = require('@/assets/images/stock-detail/stock-chevron.svg');
const helpChevron = require('@/assets/images/stock-detail/help-chevron.svg');

const formatHeldShares = (amount: number) =>
  amount.toLocaleString('en-US', { maximumFractionDigits: amount < 0.0001 ? 8 : 4 });

/** Figma 32839:1870. The annual dollar estimate uses the current price and APY. */
export const StockEarnBanner = ({
  stock,
  apy,
  amount,
  priceUsd,
  onPress,
}: {
  stock: StockVault;
  apy: number;
  amount: number;
  priceUsd: number | undefined;
  onPress: () => void;
}) => {
  const name = yieldProductName(stock.type);
  const annualUsd = ((priceUsd ?? 0) * amount * apy) / 100;
  const estimate =
    Number.isFinite(annualUsd) && annualUsd >= 1
      ? ` · about ${annualUsd.toLocaleString('en-US', {
          style: 'currency',
          currency: 'USD',
          maximumFractionDigits: 0,
        })} a year`
      : '';

  return (
    <EarnBanner
      rate={apy > 0 ? `${formatApyPercent(apy)} APY` : undefined}
      subject={`on your ${formatHeldShares(amount)} ${stock.stockToken.symbol}`}
      subtitle={`Move it to ${name}${estimate}`}
      accessibilityHint="Opens the Start earning sheet"
      onPress={onPress}
    />
  );
};

const TokenHoldingRow = ({
  ticker,
  symbol,
  amount,
  valueUsd,
  status,
  isYieldShare = false,
  onPress,
}: {
  ticker: string;
  symbol: string;
  amount: number;
  valueUsd: number | undefined;
  status: string;
  isYieldShare?: boolean;
  onPress?: () => void;
}) => {
  const quantity = `${formatHeldShares(amount)} ${symbol}`;
  const value = formatYieldUsd(valueUsd);
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${symbol}, ${quantity}, ${value}, ${status}`}
      onPress={onPress}
      className="flex-row items-center gap-3 px-4 py-[14px] active:bg-white/5"
    >
      <View className="h-10 w-10 shrink-0">
        <StockTickerIcon
          ticker={ticker}
          size={40}
          labelStyle={{ fontSize: 10, fontWeight: '600', letterSpacing: 0 }}
        />
        {isYieldShare ? (
          <Image
            accessible={false}
            source={liveDot}
            style={{ position: 'absolute', right: -2, bottom: -2, width: 16, height: 16 }}
          />
        ) : null}
      </View>
      <View className="min-w-0 flex-1 gap-[3px]">
        <Text className="text-[16px] font-semibold leading-[23px] text-white">{symbol}</Text>
        <Text className="text-[14px] leading-5 text-white/60">{quantity}</Text>
      </View>
      <View className="max-w-[48%] shrink-0 items-end gap-[3px]">
        <Text className="text-right text-[16px] font-semibold leading-[23px] text-white">
          {value}
        </Text>
        <Text className="text-right text-[14px] leading-5 text-white/60">{status}</Text>
      </View>
      {onPress ? (
        <Image
          accessible={false}
          source={isYieldShare ? yieldChevron : stockChevron}
          style={{ width: 16, height: 16 }}
        />
      ) : null}
    </Pressable>
  );
};

/** Figma 32839:1759. Show the actual token balances separately from the stock position. */
export const StockTokensCard = ({
  stock,
  stockAmount,
  stockValueUsd,
  shareAmount,
  shareValueUsd,
  apy,
  exchangeRate,
  onOpenStock,
  onOpenShares,
}: {
  stock: StockVault;
  stockAmount: number;
  stockValueUsd: number | undefined;
  shareAmount: number;
  shareValueUsd: number | undefined;
  apy: number | undefined;
  exchangeRate: number | undefined;
  onOpenStock?: () => void;
  onOpenShares: () => void;
}) => {
  const holdsStock = stockAmount > 0;
  const holdsShares = shareAmount > 0;
  if (!holdsStock && !holdsShares) return null;

  const { ticker, shareSymbol, stockToken } = stock;
  const rate = formatShareRate(stock.type, exchangeRate);
  return (
    <View className="gap-3">
      <Text className="text-[16px] leading-[23px] text-white/50">Your tokens</Text>
      <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
        {holdsShares ? (
          <TokenHoldingRow
            ticker={ticker}
            symbol={shareSymbol}
            amount={shareAmount}
            valueUsd={shareValueUsd}
            status={apy === undefined ? 'Earning' : `Earning ${formatApyPercent(apy)} APY`}
            isYieldShare
            onPress={onOpenShares}
          />
        ) : null}
        {holdsShares && holdsStock ? <View className="h-px bg-[#2A2A2A]" /> : null}
        {holdsStock ? (
          <TokenHoldingRow
            ticker={ticker}
            symbol={stockToken.symbol}
            amount={stockAmount}
            valueUsd={stockValueUsd}
            status="Not earning"
            onPress={onOpenStock}
          />
        ) : null}
      </View>
      {holdsShares ? (
        <Text className="text-[13px] leading-[18px] text-white/[0.45]">
          {`${shareSymbol} is the token you hold for ${yieldProductName(stock.type)}. The number of ${shareSymbol} stays the same. Each one becomes worth more ${stockToken.symbol} as yield is added.`}
          {rate ? ` ${rate}.` : ''}
        </Text>
      ) : null}
    </View>
  );
};

/** Figma 32839:1790. */
export const StockHowItWorksCard = ({ onPress }: { onPress: () => void }) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    className="flex-row items-center justify-between rounded-[20px] bg-[#1C1C1C] p-4 active:bg-white/5"
  >
    <Text className="text-[15px] leading-[21px] text-white">How it works</Text>
    <Image accessible={false} source={helpChevron} style={{ width: 16, height: 16 }} />
  </Pressable>
);

/* ----------------------------------------------------------------- Stats */

/**
 * Figma 32604:1222, "Stats": the token's market figures the app has, each row only
 * when it has a number. The company's market cap, P/E and dividend yield need an
 * equities data source the app doesn't have yet, so they aren't shown.
 */
export const StockStatsCard = ({ rows }: { rows: { label: string; value: string }[] }) =>
  rows.length === 0 ? null : (
    <View className="gap-3">
      <SectionTitle>Stats</SectionTitle>
      <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
        {rows.map((row, index) => (
          <View key={row.label}>
            {index > 0 ? <CardDivider /> : null}
            <View className="flex-row items-center justify-between p-4">
              <Text className="text-[15px] leading-5 text-white/70">{row.label}</Text>
              <Text className="text-[15px] font-semibold leading-5 text-white">{row.value}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );

export { formatCompactUsd };

/* ----------------------------------------------------------------- About */

/** Figma 32604:1244: what the company does, three lines and "Show more". */
export const StockAboutCard = ({ name, text }: { name: string; text: string }) => {
  const [expanded, setExpanded] = useState(false);
  return (
    <View className="gap-3">
      <SectionTitle>{`About ${name}`}</SectionTitle>
      <View className="gap-[10px] rounded-[20px] bg-[#1C1C1C] p-4">
        <Text
          className="text-[14px] leading-[21px] text-white/70"
          numberOfLines={expanded ? undefined : 3}
        >
          {text}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setExpanded(open => !open)}
          hitSlop={8}
        >
          <Text className="text-[14px] font-semibold leading-[18px] text-white">
            {expanded ? 'Show less' : 'Show more'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
};

/* -------------------------------------------------------------- Activity */

const ACTIVITY: Record<StockActivityKind, { title: string; Icon: typeof Plus }> = {
  bought: { title: 'Bought', Icon: Plus },
  sold: { title: 'Sold', Icon: Minus },
  received: { title: 'Received', Icon: ArrowDown },
  sent: { title: 'Sent', Icon: ArrowUp },
  earning: { title: 'Started earning', Icon: TrendingUp },
  withdrew: { title: 'Stopped earning', Icon: ArrowUp },
};

const shortDate = (ms: number) =>
  ms > 0 ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(ms) : '';

/** Figma 32604:1249, "Recent activity": the stock's latest buys, sells and transfers. */
export const StockActivityCard = ({
  stock,
  rows,
  priceUsd,
  timeOf,
  onOpen,
}: {
  stock: StockVault;
  rows: StockActivityRow[];
  priceUsd: number | undefined;
  timeOf: (row: StockActivityRow) => number;
  onOpen: (row: StockActivityRow) => void;
}) =>
  rows.length === 0 ? null : (
    <View className="gap-3">
      <SectionTitle>Recent activity</SectionTitle>
      <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
        {rows.map((row, index) => {
          const { title, Icon } = ACTIVITY[row.kind];
          const date = shortDate(timeOf(row));
          const detail =
            row.kind === 'bought' && row.paidUsd && row.units > 0
              ? `${date} · at ${formatStockUsd(row.paidUsd / row.units)}`
              : date;
          const usd =
            row.paidUsd ?? (priceUsd !== undefined ? Math.abs(row.units) * priceUsd : undefined);
          const positive = row.units >= 0;
          return (
            <View key={row.event.clientTxId}>
              {index > 0 ? <CardDivider /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${title} ${formatShares(Math.abs(row.units))} ${stock.ticker}, ${date}`}
                onPress={() => onOpen(row)}
                className="flex-row items-center gap-3 px-4 py-[14px] active:bg-white/5"
              >
                <View className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
                  <Icon size={20} strokeWidth={1.8} color="white" />
                </View>
                <View className="min-w-0 flex-1 gap-1">
                  <Text className="text-[16px] font-semibold leading-5 text-white">{title}</Text>
                  <Text className="text-[13px] leading-[17px] text-white/60" numberOfLines={1}>
                    {detail}
                  </Text>
                </View>
                <View className="shrink-0 items-end gap-1">
                  <Text className="text-[16px] font-semibold leading-5 text-white">
                    {`${positive ? '+' : '−'}${formatShares(Math.abs(row.units))} ${stock.ticker}`}
                  </Text>
                  {usd !== undefined ? (
                    <Text className="text-[13px] leading-[17px] text-white/60">
                      {formatStockUsd(usd)}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
