import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { Text } from '@/components/ui/text';
import { useStockChart } from '@/hooks/useStockMarket';
import { type StockChartRange, type StockPricePoint } from '@/lib/api';
import { cn } from '@/lib/utils';

import { formatStockUsd } from './format';

/** Figma 32604:1146: a 170px plot over a 14px gap. */
const CHART_HEIGHT = 170;
/** Room above and below the line, so its end dot and the reference line are never clipped. */
const PAD_TOP = 10;
const PAD_BOTTOM = 14;
const UP = '#94F27F';
const DOWN = '#FF7B72';

export const STOCK_CHART_RANGES: { key: StockChartRange; label: string; since: string }[] = [
  { key: '1D', label: '1D', since: '24h ago' },
  { key: '1W', label: '1W', since: '1 week ago' },
  { key: '1M', label: '1M', since: '1 month ago' },
  { key: '3M', label: '3M', since: '3 months ago' },
  { key: '1Y', label: '1Y', since: '1 year ago' },
  { key: 'ALL', label: 'All', since: 'Since listing' },
];

/**
 * The plot's paths for `points` in a `width` × {@link CHART_HEIGHT} box: the line, the
 * area under it, the first price's height (the reference line) and the last point (the
 * dot). Undefined for fewer than two points.
 */
export const chartGeometry = (points: StockPricePoint[], width: number) => {
  if (points.length < 2 || width <= 0) return undefined;
  const times = points.map(([time]) => time);
  const prices = points.map(([, price]) => price);
  const minTime = Math.min(...times);
  const maxTime = Math.max(...times);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const spanTime = maxTime - minTime || 1;
  // A flat line sits in the middle rather than on the floor.
  const spanPrice = high - low || Math.max(high * 0.01, 1);
  const base = high - low === 0 ? low - spanPrice / 2 : low;
  const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
  const x = (time: number) => ((time - minTime) / spanTime) * width;
  const y = (price: number) => PAD_TOP + plotHeight - ((price - base) / spanPrice) * plotHeight;

  const line = points
    .map(
      ([time, price], index) =>
        `${index === 0 ? 'M' : 'L'}${x(time).toFixed(1)} ${y(price).toFixed(1)}`,
    )
    .join(' ');
  const area = `${line} L${width.toFixed(1)} ${CHART_HEIGHT} L0 ${CHART_HEIGHT} Z`;
  const [lastTime, lastPrice] = points[points.length - 1];
  return {
    line,
    area,
    referenceY: y(points[0][1]),
    end: { x: x(lastTime), y: y(lastPrice) },
    isUp: lastPrice >= points[0][1],
  };
};

/**
 * The stock page's price chart (Figma 32604:1145): the token's price over a range, a
 * caption with the range's first price, and the range picker. Green when the range
 * ended up, red when down.
 */
export default function StockPriceChart({ ticker }: { ticker: string }) {
  const [range, setRange] = useState<StockChartRange>('1D');
  const [width, setWidth] = useState(0);
  const { data: points, isLoading, isError, isPlaceholderData } = useStockChart(ticker, range);
  // The range the drawn points belong to. While a new range loads, the last one's line
  // stays up (dimmed) with its own caption, never under the new range's label.
  const [shownRange, setShownRange] = useState<StockChartRange>(range);
  useEffect(() => {
    if (points && !isPlaceholderData) setShownRange(range);
  }, [points, isPlaceholderData, range]);
  const isSwitching = isPlaceholderData || shownRange !== range;
  const geometry = useMemo(() => chartGeometry(points ?? [], width), [points, width]);
  const color = geometry?.isUp === false ? DOWN : UP;
  const since = STOCK_CHART_RANGES.find(option => option.key === shownRange)?.since ?? '';
  const first = points?.[0]?.[1];

  return (
    <View className="gap-[14px]">
      <View
        style={{ height: CHART_HEIGHT }}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        accessibilityLabel={`${ticker} price chart, ${since}`}
      >
        {geometry ? (
          <Svg width={width} height={CHART_HEIGHT} opacity={isSwitching ? 0.4 : 1}>
            <Defs>
              <LinearGradient
                id="stockChartFill"
                x1="0"
                y1="0"
                x2="0"
                y2={CHART_HEIGHT}
                gradientUnits="userSpaceOnUse"
              >
                <Stop offset="0" stopColor={color} stopOpacity={0.26} />
                <Stop offset="1" stopColor={color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Line
              x1={0}
              x2={width}
              y1={geometry.referenceY}
              y2={geometry.referenceY}
              stroke="white"
              strokeOpacity={0.25}
              strokeDasharray="2 5"
            />
            <Path d={geometry.area} fill="url(#stockChartFill)" />
            <Path
              d={geometry.line}
              stroke={color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Circle cx={geometry.end.x} cy={geometry.end.y} r={8} fill={color} fillOpacity={0.22} />
            <Circle cx={geometry.end.x} cy={geometry.end.y} r={4} fill={color} />
          </Svg>
        ) : (
          <View className="flex-1 items-center justify-center">
            {isLoading ? (
              <ActivityIndicator color="rgba(255,255,255,0.5)" />
            ) : (
              <Text className="text-[13px] text-white/40">
                {isError ? 'The chart couldn’t load. Try again shortly.' : 'No price history yet'}
              </Text>
            )}
          </View>
        )}
      </View>

      <View className="flex-row justify-between">
        <Text className="text-[13px] leading-[17px] text-white/40">
          {first !== undefined ? `${since} ${formatStockUsd(first)}` : ' '}
        </Text>
        <Text className="text-[13px] leading-[17px] text-white/40">Today</Text>
      </View>

      <View className="flex-row rounded-full bg-[#1C1C1C] p-1">
        {STOCK_CHART_RANGES.map(option => {
          const selected = option.key === range;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityLabel={`Show ${option.since === 'Since listing' ? 'all time' : option.since.replace(' ago', '')}`}
              accessibilityState={{ selected }}
              onPress={() => setRange(option.key)}
              className={cn(
                'h-8 flex-1 items-center justify-center rounded-full',
                selected ? 'bg-white/[0.12]' : 'active:bg-white/5',
              )}
            >
              <Text
                className={cn(
                  'text-[14px] font-medium leading-5',
                  selected ? 'text-white' : 'text-white/60',
                )}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
