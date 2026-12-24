import {
  areaPath,
  blendHeights,
  CHART_HEIGHT,
  chartScale,
  easeOutCubic,
  formatPointTime,
  linePath,
  nearestPointIndex,
  PAD_BOTTOM,
  PAD_TOP,
  sampleHeights,
  SAMPLES,
} from '@/components/Stocks/StockPage/chartMath';
import { type StockPricePoint } from '@/lib/api';

const PLOT = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

describe('chartScale', () => {
  it('needs two points and a width', () => {
    expect(chartScale([], 300)).toBeUndefined();
    expect(chartScale([[1, 100]], 300)).toBeUndefined();
    expect(
      chartScale(
        [
          [1, 100],
          [2, 110],
        ],
        0,
      ),
    ).toBeUndefined();
  });

  it('spans the width and the plot, and reads the direction', () => {
    const points: StockPricePoint[] = [
      [0, 100],
      [50, 90],
      [100, 120],
    ];
    const scale = chartScale(points, 200)!;
    expect(scale.x(0)).toBe(0);
    expect(scale.x(100)).toBe(200);
    expect(scale.y(120)).toBe(PAD_TOP);
    expect(scale.y(90)).toBe(PAD_TOP + PLOT);
    expect(scale.referenceY).toBe(scale.y(100));
    expect(scale.isUp).toBe(true);
    expect(
      chartScale(
        [
          [0, 120],
          [100, 100],
        ],
        200,
      )!.isUp,
    ).toBe(false);
  });

  it('draws a flat range across the middle rather than on the floor', () => {
    const scale = chartScale(
      [
        [0, 100],
        [100, 100],
      ],
      200,
    )!;
    expect(scale.y(100)).toBeCloseTo(PAD_TOP + PLOT / 2, 5);
  });
});

describe('sampleHeights', () => {
  it('samples every series at the same number of points, interpolating between them', () => {
    const points: StockPricePoint[] = [
      [0, 100],
      [100, 200],
    ];
    const scale = chartScale(points, 300)!;
    const heights = sampleHeights(points, scale);
    expect(heights).toHaveLength(SAMPLES);
    expect(heights[0]).toBe(scale.y(100));
    expect(heights[SAMPLES - 1]).toBe(scale.y(200));
    // Halfway in time is halfway in price on a straight line.
    const middle = (SAMPLES - 1) / 2;
    expect((heights[Math.floor(middle)] + heights[Math.ceil(middle)]) / 2).toBeCloseTo(
      scale.y(150),
      5,
    );
  });
});

describe('paths', () => {
  it('runs the line across the width and closes the area on the floor', () => {
    expect(linePath([10, 20, 30], 200)).toBe('M0.0 10.0 L100.0 20.0 L200.0 30.0');
    expect(areaPath([10, 20], 100)).toBe(
      `M0.0 10.0 L100.0 20.0 L100.0 ${CHART_HEIGHT} L0 ${CHART_HEIGHT} Z`,
    );
  });
});

describe('scrubbing', () => {
  it('finds the point nearest the pointer by time', () => {
    const points: StockPricePoint[] = [
      [0, 100],
      [50, 110],
      [100, 105],
    ];
    const scale = chartScale(points, 200)!;
    expect(nearestPointIndex(points, scale, 0)).toBe(0);
    expect(nearestPointIndex(points, scale, 90)).toBe(1);
    expect(nearestPointIndex(points, scale, 160)).toBe(2);
  });

  it('writes the time as precisely as the range needs', () => {
    // Local time, as the label shows it: a UTC instant reads :05 in IST.
    const time = new Date(2026, 11, 2, 14, 35).getTime();
    expect(formatPointTime(time, '1D')).toMatch(/^2:35/);
    expect(formatPointTime(time, '1W')).toMatch(/^Dec 2/);
    expect(formatPointTime(time, '1Y')).toMatch(/2026/);
  });
});

describe('morphing', () => {
  it('eases out and blends each point toward its target', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(blendHeights([0, 100], [100, 0], 0.25)).toEqual([25, 75]);
    expect(blendHeights([0, 100], [100, 0], 1)).toEqual([100, 0]);
  });
});
