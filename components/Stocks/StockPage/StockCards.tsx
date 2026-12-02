import { type ReactNode, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Info,
  Minus,
  Plus,
  TrendingUp,
} from 'lucide-react-native';

import { ApyTag } from '@/components/Earn/EarnChips';
import StockTickerIcon from '@/components/StockTickerIcon';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { type StockVault } from '@/constants/stockVaults';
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
 * price large with the cents dimmed, and the last 24 hours' change.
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
  const [whole, cents] = formatStockUsd(priceUsd).split('.');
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
          accessibilityLabel={formatStockUsd(priceUsd)}
        >
          {whole}
          {cents !== undefined ? (
            <Text className="text-[45px] font-semibold text-white/35">.{cents}</Text>
          ) : null}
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
  /** Whether the stock has a yield, for the earning split. */
  hasYield: boolean;
};

/**
 * Figma 32604:1173, "Your position": how much of the stock the user has, split into
 * what earns and what doesn't when the stock has a yield, then its value and, where
 * they can be worked out, the return, the yield earned and the average price.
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

  const showSplit = hasYield && total > 0;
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
              {earning > 0 ? (
                <View className="h-full rounded-[3px] bg-[#94F27F]" style={{ flex: earning }} />
              ) : null}
              {notEarning > 0 ? (
                <View className="h-full rounded-[3px] bg-white/20" style={{ flex: notEarning }} />
              ) : null}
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

/* ----------------------------------------------------------------- Yield */

const RowIcon = ({
  tone = 'neutral',
  children,
}: {
  tone?: 'positive' | 'neutral';
  children: ReactNode;
}) => (
  <View
    className={cn(
      'h-10 w-10 items-center justify-center rounded-full',
      tone === 'positive' ? 'bg-[#94F27F]/[0.14]' : 'bg-white/10',
    )}
  >
    {children}
  </View>
);

const CardRow = ({
  icon,
  title,
  subtitle,
  trailing,
  onPress,
  accessibilityLabel,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  trailing?: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) => (
  <Pressable
    disabled={!onPress}
    accessibilityRole={onPress ? 'button' : undefined}
    accessibilityLabel={accessibilityLabel ?? title}
    onPress={onPress}
    className="flex-row items-center gap-3 p-4 active:bg-white/5"
  >
    {icon}
    <View className="min-w-0 flex-1 gap-[3px]">
      <Text className="text-[16px] font-semibold leading-5 text-white" numberOfLines={1}>
        {title}
      </Text>
      <Text className="text-[14px] leading-[18px] text-white/60">{subtitle}</Text>
    </View>
    {trailing ?? (onPress ? <ChevronRight size={16} strokeWidth={1.8} color="#8A8A8A" /> : null)}
  </Pressable>
);

/**
 * Figma 32604:1199, the yield card: a row to start earning on the shares that don't
 * yet, the earning row (into the yield, to withdraw), and How it works. A stock with no
 * yield (Figma 32604:1724) keeps only How it works.
 */
export const StockYieldCard = ({
  stock,
  apy,
  notEarning,
  canStart,
  showEarning,
  onStart,
  onOpenEarning,
  onHowItWorks,
}: {
  stock: StockVault;
  /** Undefined for a stock with no yield. */
  apy: number | undefined;
  notEarning: number;
  /** Whether the yield is offered to this user, so more can go into it. */
  canStart: boolean;
  /** The earning row: for a stock with a yield, or shares still in one. */
  showEarning: boolean;
  onStart: () => void;
  onOpenEarning: () => void;
  onHowItWorks: () => void;
}) => {
  // No rate to quote (none yet, or the yield pays nothing): no number at all, never 0.0%.
  const rate = apy !== undefined ? `${apy.toFixed(1)}% APY` : undefined;
  const rows: ReactNode[] = [];
  if (rate && notEarning > 0 && canStart) {
    rows.push(
      <CardRow
        key="start"
        icon={
          <RowIcon>
            <TrendingUp size={20} strokeWidth={1.8} color={GREEN} />
          </RowIcon>
        }
        title={`${formatShares(notEarning)} ${stock.ticker} isn't earning`}
        subtitle={`Start earning ${rate} on it`}
        trailing={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Start earning on ${formatShares(notEarning)} ${stock.ticker}`}
            onPress={onStart}
            className="rounded-full bg-[#94F27F] px-[14px] py-[7px] active:opacity-80"
          >
            <Text className="text-[14px] font-semibold leading-[18px] text-[#121212]">Start</Text>
          </Pressable>
        }
      />,
    );
  }
  if (showEarning) {
    rows.push(
      <CardRow
        key="earning"
        icon={
          <RowIcon tone="positive">
            <TrendingUp size={20} strokeWidth={1.8} color={GREEN} />
          </RowIcon>
        }
        title={rate ? `Earning ${rate}` : 'Earning'}
        subtitle={`Paid in ${stock.ticker} and added to your shares`}
        onPress={onOpenEarning}
      />,
    );
  }
  rows.push(
    <CardRow
      key="how"
      icon={
        <RowIcon>
          <Info size={20} strokeWidth={1.8} color="white" />
        </RowIcon>
      }
      title="How it works"
      subtitle="Yield, fees, selling and FAQ"
      onPress={onHowItWorks}
    />,
  );
  return (
    <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
      {rows.map((row, index) => (
        <View key={index}>
          {index > 0 ? <CardDivider /> : null}
          {row}
        </View>
      ))}
    </View>
  );
};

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
                <RowIcon>
                  <Icon size={20} strokeWidth={1.8} color="white" />
                </RowIcon>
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
