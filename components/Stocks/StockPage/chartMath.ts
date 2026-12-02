import { type StockChartRange, type StockPricePoint } from '@/lib/api';

/** Figma 32604:1146: a 170px plot. */
export const CHART_HEIGHT = 170;
/** Room above and below the line, for its end dot and the scrub label. */
export const PAD_TOP = 10;
export const PAD_BOTTOM = 14;
/**
 * Points every series is resampled to, so one range can morph into the next: the same
 * number of points on both sides of the animation. Finer than a phone's plot is wide.
 */
export const SAMPLES = 160;

export type ChartScale = {
  /** Plot x for a timestamp. */
  x: (time: number) => number;
  /** Plot y for a price. */
  y: (price: number) => number;
  /** The range's first price, as a height: the dashed reference line. */
  referenceY: number;
  /** Whether the range ended at or above where it started. */
  isUp: boolean;
  minTime: number;
  maxTime: number;
};

/** How `points` map into a `width` × {@link CHART_HEIGHT} plot. Undefined for fewer than two. */
export const chartScale = (points: StockPricePoint[], width: number): ChartScale | undefined => {
  if (points.length < 2 || width <= 0) return undefined;
  const times = points.map(([time]) => time);
  const prices = points.map(([, price]) => price);
  const minTime = Math.min(...times);
  const maxTime = Math.max(...times);
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const spanTime = maxTime - minTime || 1;
  // A flat line sits in the middle rather than on the floor.
  const flat = high - low === 0;
  const spanPrice = flat ? Math.max(high * 0.01, 1) : high - low;
  const base = flat ? low - spanPrice / 2 : low;
  const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
  const y = (price: number) => PAD_TOP + plotHeight - ((price - base) / spanPrice) * plotHeight;
  return {
    x: time => ((time - minTime) / spanTime) * width,
    y,
    referenceY: y(points[0][1]),
    isUp: points[points.length - 1][1] >= points[0][1],
    minTime,
    maxTime,
  };
};

/**
 * The line's height at {@link SAMPLES} evenly spaced times across the range, read off the
 * points in between: the shape an animation morphs to and from.
 */
export const sampleHeights = (points: StockPricePoint[], scale: ChartScale): number[] => {
  const heights: number[] = [];
  let index = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const time = scale.minTime + ((scale.maxTime - scale.minTime) * i) / (SAMPLES - 1);
    while (index < points.length - 2 && points[index + 1][0] < time) index++;
    const [t0, p0] = points[index];
    const [t1, p1] = points[index + 1];
    const share = t1 === t0 ? 0 : Math.min(Math.max((time - t0) / (t1 - t0), 0), 1);
    heights.push(scale.y(p0 + (p1 - p0) * share));
  }
  return heights;
};

/** The line through `heights`, spread across `width`. */
export const linePath = (heights: number[], width: number) =>
  heights
    .map(
      (y, i) =>
        `${i === 0 ? 'M' : 'L'}${((i / (heights.length - 1)) * width).toFixed(1)} ${y.toFixed(1)}`,
    )
    .join(' ');

/** The area under {@link linePath}, closed along the plot's floor. */
export const areaPath = (heights: number[], width: number) =>
  `${linePath(heights, width)} L${width.toFixed(1)} ${CHART_HEIGHT} L0 ${CHART_HEIGHT} Z`;

/** The point nearest plot x `px`, by time. */
export const nearestPointIndex = (points: StockPricePoint[], scale: ChartScale, px: number) => {
  let best = 0;
  let bestDistance = Infinity;
  points.forEach(([time], index) => {
    const distance = Math.abs(scale.x(time) - px);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
};

/** Ease-out cubic: fast at first, settling into place. */
export const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** `from` moved toward `to` by `t` (0…1), point by point. */
export const blendHeights = (from: number[], to: number[], t: number) =>
  to.map((target, i) => (from[i] ?? target) + (target - (from[i] ?? target)) * t);

/**
 * A scrubbed point's time, as precise as its range: the hour and minute over a day, the
 * day and hour over a week or month, the date beyond.
 */
export const formatPointTime = (time: number, range: StockChartRange) => {
  const date = new Date(time);
  if (range === '1D') {
    return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(date);
  }
  if (range === '1W' || range === '1M') {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
    }).format(date);
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};
