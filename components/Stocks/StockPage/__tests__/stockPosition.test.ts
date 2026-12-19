import {
  activityTimeMs,
  stockActivityRows,
  stockCostBasis,
  stockUnrealizedReturn,
  stockYieldEarned,
} from '@/components/Stocks/StockPage/stockPosition';
import { getStockVault } from '@/constants/stockVaults';
import { type ActivityEvent, TransactionStatus, TransactionType, VaultType } from '@/lib/types';

const AAPL = getStockVault(VaultType.AAPL)!;
const NVDA = getStockVault(VaultType.NVDA)!;

const event = (overrides: Partial<ActivityEvent>): ActivityEvent => ({
  clientTxId: Math.random().toString(36),
  title: '',
  timestamp: '1764633600',
  type: TransactionType.SWAP,
  status: TransactionStatus.SUCCESS,
  amount: '0',
  symbol: 'USDC',
  ...overrides,
});

const buy = (input: string, inputAmount: string, outputAmount: string, timestamp = '1764633600') =>
  event({
    timestamp,
    metadata: { inputToken: input, outputToken: 'AAPLc', inputAmount, outputAmount },
  });

const settledLifiBuy = {
  lifiStatus: 'DONE',
  lifiSubstatus: 'COMPLETED',
  outputToken: 'NVDAc',
  outputAmount: '0.08',
};

describe('stockCostBasis', () => {
  it('averages the buys paid in dollars', () => {
    const basis = stockCostBasis(AAPL, [
      buy('USDC', '650', '3'),
      buy('USDT', '300', '1'),
      // Paid in ETH: no dollar price, left out.
      buy('ETH', '0.2', '2'),
    ]);
    expect(basis).toEqual({ averagePrice: 237.5, units: 4, buys: 2 });
  });

  it('has none without a buy in dollars', () => {
    expect(stockCostBasis(AAPL, [buy('ETH', '0.2', '2')])).toBeUndefined();
    expect(stockCostBasis(AAPL, [])).toBeUndefined();
  });

  it('recovers the debit from a settled LI.FI buy whose input metadata was overwritten', () => {
    const swap = event({ symbol: 'USDT', amount: '11.20', metadata: settledLifiBuy });

    expect(stockCostBasis(NVDA, [swap])).toEqual({ averagePrice: 140, units: 0.08, buys: 1 });
    expect(stockActivityRows(NVDA, [swap])[0]).toMatchObject({ units: 0.08, paidUsd: 11.2 });
  });

  it('uses the recorded swap input when settlement retained it', () => {
    const swap = event({
      symbol: 'USDT',
      amount: '11.20',
      metadata: { ...settledLifiBuy, inputToken: 'USDT', inputAmount: '12' },
    });

    expect(stockCostBasis(NVDA, [swap])?.averagePrice).toBe(150);
  });

  it.each(['REFUNDED', 'PARTIAL', undefined])(
    'requires confirmed completion to recover a missing debit (%s)',
    lifiSubstatus => {
      const swap = event({
        symbol: 'USDT',
        amount: '11.20',
        metadata: { ...settledLifiBuy, lifiSubstatus },
      });

      expect(stockCostBasis(NVDA, [swap])).toBeUndefined();
    },
  );

  it('requires a dollar coin and positive debit when recovering a settled buy', () => {
    const nonDollarBuy = event({ symbol: 'ETH', amount: '0.004', metadata: settledLifiBuy });
    const noDebit = event({ symbol: 'USDT', amount: '0', metadata: settledLifiBuy });

    expect(stockCostBasis(NVDA, [nonDollarBuy, noDebit])).toBeUndefined();
  });

  it('ignores failed swaps and other stocks', () => {
    expect(
      stockCostBasis(AAPL, [
        { ...buy('USDC', '650', '3'), status: TransactionStatus.FAILED },
        event({
          metadata: {
            inputToken: 'USDC',
            outputToken: 'NVDAc',
            inputAmount: '100',
            outputAmount: '1',
          },
        }),
      ]),
    ).toBeUndefined();
  });

  it('removes sold units before combining the remaining basis with a later buy', () => {
    const sale = event({
      timestamp: '200',
      metadata: { inputToken: 'AAPLc', inputAmount: '2', outputToken: 'USDC' },
    });
    const basis = stockCostBasis(AAPL, [
      buy('USDC', '300', '1', '300'),
      sale,
      buy('USDC', '600', '3', '100'),
    ]);

    expect(basis).toEqual({ averagePrice: 250, units: 2, buys: 2 });
    expect(stockUnrealizedReturn(basis, 5, 300)).toEqual({ gainUsd: 100, gainPercent: 20 });
  });

  it('counts duplicate activity records for the same purchase and sale once', () => {
    const purchase = { ...buy('USDC', '600', '3', '100'), hash: '0x123' };
    const sale = event({
      hash: '0x456',
      timestamp: '200',
      metadata: { inputToken: 'AAPLc', inputAmount: '1', outputToken: 'USDC' },
    });
    const saleTransfer = event({
      hash: sale.hash,
      timestamp: '200',
      type: TransactionType.SEND,
      symbol: 'AAPLc',
      amount: '1',
    });

    const basis = stockCostBasis(AAPL, [
      saleTransfer,
      sale,
      purchase,
      { ...purchase, clientTxId: 'duplicate-purchase' },
    ]);

    expect(basis).toEqual({ averagePrice: 200, units: 2, buys: 1 });
  });

  it('keeps a closed position closed when tokens are received later', () => {
    const send = event({
      timestamp: '200',
      type: TransactionType.SEND,
      symbol: 'AAPLc',
      amount: '3',
    });
    const receive = event({
      timestamp: '300',
      type: TransactionType.RECEIVE,
      symbol: 'AAPLc',
      amount: '3',
    });
    const basis = stockCostBasis(AAPL, [receive, send, buy('USDC', '600', '3', '100')]);

    expect(stockUnrealizedReturn(basis, 3, 300)).toBeUndefined();
  });

  it('caps return at current units and waits for a price', () => {
    const basis = stockCostBasis(AAPL, [buy('USDC', '600', '3')]);

    expect(stockUnrealizedReturn(basis, 1, 180)).toEqual({ gainUsd: -20, gainPercent: -10 });
    expect(stockUnrealizedReturn(basis, 1, undefined)).toBeUndefined();
  });
});

describe('stockYieldEarned', () => {
  const deposit = (vault: string, depositAmount: string) =>
    ({ vault: { id: vault.toLowerCase() }, depositAmount }) as never;
  const withdraw = (vault: string, amountOfAssets: string, requestStatus = 'SOLVED') =>
    ({ vault: { id: vault.toLowerCase() }, amountOfAssets, requestStatus }) as never;

  it('is what the position redeems for and was withdrawn, less what went in', () => {
    // 3 AAPLc in (8 decimals), 1 out, 2.0412 earning now: 0.0412 earned.
    const earned = stockYieldEarned(AAPL, 2.0412, {
      deposits: [deposit(AAPL.vault, '300000000'), deposit(NVDA.vault, '900000000')],
      withdraws: [withdraw(AAPL.vault, '100000000'), withdraw(AAPL.vault, '50000000', 'CANCELLED')],
    });
    expect(earned).toBeCloseTo(0.0412, 8);
  });

  it('is unknown without history or a deposit, and never negative', () => {
    expect(stockYieldEarned(AAPL, 1, undefined)).toBeUndefined();
    expect(stockYieldEarned(AAPL, 1, { deposits: [], withdraws: [] })).toBeUndefined();
    expect(
      stockYieldEarned(AAPL, 0.99, { deposits: [deposit(AAPL.vault, '100000000')], withdraws: [] }),
    ).toBe(0);
  });
});

describe('stockActivityRows', () => {
  it('reads buys, sells, transfers and the yield, newest first', () => {
    const rows = stockActivityRows(AAPL, [
      buy('USDC', '650', '3', '100'),
      event({
        timestamp: '300',
        metadata: {
          inputToken: 'AAPLc',
          outputToken: 'USDC',
          inputAmount: '1',
          outputAmount: '352',
        },
      }),
      event({ timestamp: '200', type: TransactionType.RECEIVE, symbol: 'AAPLc', amount: '2' }),
      event({ timestamp: '400', type: TransactionType.DEPOSIT, symbol: 'AAPLc', amount: '2' }),
      event({ timestamp: '500', type: TransactionType.WITHDRAW, symbol: 'soAAPL', amount: '1' }),
      // Someone else's stock and a failed row: not here.
      event({ timestamp: '600', type: TransactionType.RECEIVE, symbol: 'NVDAc', amount: '5' }),
      event({
        timestamp: '700',
        type: TransactionType.RECEIVE,
        symbol: 'AAPLc',
        amount: '1',
        status: TransactionStatus.FAILED,
      }),
    ]);
    expect(rows.map(row => [row.kind, row.units])).toEqual([
      ['withdrew', 1],
      ['earning', 2],
      ['sold', -1],
      ['received', 2],
      ['bought', 3],
    ]);
    expect(rows[4].paidUsd).toBe(650);
  });
});

describe('activityTimeMs', () => {
  it('reads seconds, and a date string on older rows', () => {
    expect(activityTimeMs(event({ timestamp: '1764633600' }))).toBe(1764633600000);
    expect(activityTimeMs(event({ timestamp: '2026-12-02T00:00:00Z' }))).toBe(
      Date.parse('2026-12-02T00:00:00Z'),
    );
    expect(activityTimeMs(event({ timestamp: 'nonsense' }))).toBe(0);
  });
});
