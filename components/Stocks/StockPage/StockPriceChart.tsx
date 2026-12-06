import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Platform, Pressable, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { Text } from '@/components/ui/text';
import { useStockChart } from '@/hooks/useStockMarket';
import { type StockChartRange } from '@/lib/api';
import { cn } from '@/lib/utils';

import {
  areaPath,
  blendHeights,
  CHART_HEIGHT,
  chartScale,
  easeOutCubic,
  formatPointTime,
  linePath,
  nearestPointIndex,
  sampleHeights,
} from './chartMath';
import { formatStockUsd } from './format';

const UP = '#94F27F';
const DOWN = '#FF7B72';
/** How long one range takes to morph into the next. */
const MORPH_MS = 450;

export const STOCK_CHART_RANGES: { key: StockChartRange; label: string; since: string }[] = [
  { key: '1D', label: '1D', since: '24h ago' },
  { key: '1W', label: '1W', since: '1 week ago' },
  { key: '1M', label: '1M', since: '1 month ago' },
  { key: '3M', label: '3M', since: '3 months ago' },
  { key: '1Y', label: '1Y', since: '1 year ago' },
  { key: 'ALL', label: 'All', since: 'Since listing' },
];

type Frame = { heights: number[]; referenceY: number };

/**
 * Morphs the drawn line toward `target` whenever it changes: every series is sampled at
 * the same points, so each one moves to its new height. The first line rises from its
 * reference line. With no target while `isPending` (points loading, no width yet) the
 * last line is kept to morph from; with none otherwise (a range with fewer than two
 * points) it is cleared, so the empty state shows rather than another range's line.
 */
const useMorph = (target: Frame | undefined, isPending: boolean) => {
  const [frame, setFrame] = useState<Frame | undefined>(undefined);
  const shown = useRef<Frame | undefined>(undefined);
  const [isMorphing, setIsMorphing] = useState(false);

  useEffect(() => {
    if (!target) {
      if (!isPending) {
        shown.current = undefined;
        setFrame(undefined);
        setIsMorphing(false);
      }
      return;
    }
    const from: Frame = shown.current ?? {
      heights: target.heights.map(() => target.referenceY),
      referenceY: target.referenceY,
    };
    const start = Date.now();
    let handle = 0;
    setIsMorphing(true);
    const step = () => {
      const t = easeOutCubic(Math.min((Date.now() - start) / MORPH_MS, 1));
      const next: Frame = {
        heights: blendHeights(from.heights, target.heights, t),
        referenceY: from.referenceY + (target.referenceY - from.referenceY) * t,
      };
      shown.current = next;
      setFrame(next);
      if (t < 1) handle = requestAnimationFrame(step);
      else setIsMorphing(false);
    };
    handle = requestAnimationFrame(step);
    return () => cancelAnimationFrame(handle);
  }, [target, isPending]);

  return { frame, isMorphing };
};

/**
 * The stock page's price chart (Figma 32604:1145): the token's price over a range, a
 * caption with the range's first price, and the range picker. Green when the range ended
 * up, red when down. Hovering (web) or dragging across it shows the price and time at that
 * point; switching ranges morphs the line from one into the next.
 */
export default function StockPriceChart({ ticker }: { ticker: string }) {
  const [range, setRange] = useState<StockChartRange>('1D');
  const [width, setWidth] = useState(0);
  const [scrubX, setScrubX] = useState<number | null>(null);
  const [labelWidth, setLabelWidth] = useState(0);
  const { data: points, isLoading, isError, isPlaceholderData } = useStockChart(ticker, range);

  // The range the drawn points belong to: while a new one loads, the last range's line
  // and caption stay up together.
  const [shownRange, setShownRange] = useState<StockChartRange>(range);
  useEffect(() => {
    if (points && !isPlaceholderData) setShownRange(range);
  }, [points, isPlaceholderData, range]);
  const isSwitching = isPlaceholderData || shownRange !== range;

  const scale = useMemo(() => chartScale(points ?? [], width), [points, width]);
  const target = useMemo<Frame | undefined>(
    () =>
      scale && points
        ? { heights: sampleHeights(points, scale), referenceY: scale.referenceY }
        : undefined,
    [points, scale],
  );
  const { frame, isMorphing } = useMorph(target, isLoading || isPlaceholderData || width <= 0);

  const color = scale?.isUp === false ? DOWN : UP;
  const since = STOCK_CHART_RANGES.find(option => option.key === shownRange)?.since ?? '';
  const first = points?.[0]?.[1];

  // The scrubbed point, once the line has settled on the points it shows.
  const scrubbed =
    scrubX !== null && scale && points && !isMorphing && !isSwitching
      ? points[nearestPointIndex(points, scale, scrubX)]
      : undefined;
  const scrubPoint =
    scrubbed && scale ? { x: scale.x(scrubbed[0]), y: scale.y(scrubbed[1]) } : undefined;

  // The latest handler in a ref, so the once-made responder always sees the current width.
  const moveTo = useRef<(x: number) => void>(() => {});
  moveTo.current = x => setScrubX(Math.min(Math.max(x, 0), width));
  const responder = useMemo(
    () =>
      PanResponder.create({
        // Claimed only once a drag goes sideways, so a vertical swipe that starts on the
        // chart still scrolls the page.
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: event => moveTo.current(event.nativeEvent.locationX),
        onPanResponderMove: event => moveTo.current(event.nativeEvent.locationX),
        onPanResponderRelease: () => setScrubX(null),
        onPanResponderTerminate: () => setScrubX(null),
      }),
    [],
  );
  // A mouse scrubs on hover, without a press. Measured from the chart's own box, so the
  // element under the pointer (the line, the label) doesn't shift it.
  const hoverProps =
    Platform.OS === 'web'
      ? {
          onPointerMove: (event: { nativeEvent: { clientX: number }; currentTarget: unknown }) => {
            const box = (event.currentTarget as HTMLElement).getBoundingClientRect?.();
            if (box) moveTo.current(event.nativeEvent.clientX - box.left);
          },
          onPointerLeave: () => setScrubX(null),
        }
      : {};

  const label =
    scrubbed !== undefined
      ? `${formatStockUsd(scrubbed[1])} · ${formatPointTime(scrubbed[0], shownRange)}`
      : undefined;
  const labelLeft =
    scrubPoint !== undefined
      ? Math.min(Math.max(scrubPoint.x - labelWidth / 2, 0), Math.max(width - labelWidth, 0))
      : 0;
  const endY = frame ? frame.heights[frame.heights.length - 1] : 0;

  return (
    <View className="gap-[14px]">
      <View
        style={{ height: CHART_HEIGHT }}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        accessibilityLabel={`${ticker} price chart, ${since}`}
        {...responder.panHandlers}
        {...hoverProps}
      >
        {frame && width > 0 ? (
          <Svg
            width={width}
            height={CHART_HEIGHT}
            opacity={isSwitching ? 0.4 : 1}
            pointerEvents="none"
          >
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
              y1={frame.referenceY}
              y2={frame.referenceY}
              stroke="white"
              strokeOpacity={0.25}
              strokeDasharray="2 5"
            />
            <Path d={areaPath(frame.heights, width)} fill="url(#stockChartFill)" />
            <Path
              d={linePath(frame.heights, width)}
              stroke={color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            {scrubPoint ? (
              <>
                <Line
                  x1={scrubPoint.x}
                  x2={scrubPoint.x}
                  y1={0}
                  y2={CHART_HEIGHT}
                  stroke="white"
                  strokeOpacity={0.35}
                  strokeWidth={1}
                />
                <Circle cx={scrubPoint.x} cy={scrubPoint.y} r={8} fill={color} fillOpacity={0.22} />
                <Circle cx={scrubPoint.x} cy={scrubPoint.y} r={4} fill={color} />
              </>
            ) : (
              <>
                <Circle cx={width} cy={endY} r={8} fill={color} fillOpacity={0.22} />
                <Circle cx={width} cy={endY} r={4} fill={color} />
              </>
            )}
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
        {label ? (
          <View
            pointerEvents="none"
            onLayout={event => setLabelWidth(event.nativeEvent.layout.width)}
            className="absolute top-0 rounded-full bg-[#2A2A2A] px-[10px] py-1"
            style={{ left: labelLeft }}
          >
            <Text className="text-[12px] font-medium leading-4 text-white" numberOfLines={1}>
              {label}
            </Text>
          </View>
        ) : null}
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
              onPress={() => {
                setScrubX(null);
                setRange(option.key);
              }}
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
