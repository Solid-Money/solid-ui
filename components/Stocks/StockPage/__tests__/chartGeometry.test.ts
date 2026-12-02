import { chartGeometry } from '@/components/Stocks/StockPage/StockPriceChart';

jest.mock('@/hooks/useStockMarket', () => ({ useStockChart: jest.fn() }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('react-native-svg', () => ({}));

describe('chartGeometry', () => {
  it('needs two points and a width', () => {
    expect(chartGeometry([], 300)).toBeUndefined();
    expect(chartGeometry([[1, 100]], 300)).toBeUndefined();
    expect(
      chartGeometry(
        [
          [1, 100],
          [2, 110],
        ],
        0,
      ),
    ).toBeUndefined();
  });

  it('spans the width, ends on the last point and reads the direction', () => {
    const up = chartGeometry(
      [
        [0, 100],
        [50, 90],
        [100, 120],
      ],
      200,
    )!;
    expect(up.line.startsWith('M0.0 ')).toBe(true);
    expect(up.end.x).toBe(200);
    // The highest price is at the top of the plot, below its padding.
    expect(up.end.y).toBe(10);
    expect(up.isUp).toBe(true);
    // The reference line is the first price, between the low and the high.
    expect(up.referenceY).toBeGreaterThan(up.end.y);

    const down = chartGeometry(
      [
        [0, 120],
        [100, 100],
      ],
      200,
    )!;
    expect(down.isUp).toBe(false);
  });

  it('draws a flat range across the middle rather than on the floor', () => {
    const flat = chartGeometry(
      [
        [0, 100],
        [100, 100],
      ],
      200,
    )!;
    expect(flat.end.y).toBeCloseTo(10 + (170 - 10 - 14) / 2, 5);
  });
});
