import { Address, decodeFunctionData, maxUint256 } from 'viem';

import { Safe_ABI } from '@/lib/abis/Safe';
import { SolidCashModuleV3_ABI } from '@/lib/abis/SolidCashModuleV3';
import {
  buildStocksTurnOnTransactions,
  IN_FLIGHT_TTL_MS,
  isInFlightSettled,
  pendingCardPayments,
  settleStatusRead,
  stocksBlocker,
  type StocksCoreSnapshot,
  stocksStatus,
  type StocksV2Snapshot,
} from '@/lib/stocksTurnOn';
import { SENTINEL_MODULES } from '@/lib/utils/safeModules';

const SAFE = '0x1111111111111111111111111111111111111111' as Address;
const V2 = '0x2222222222222222222222222222222222222222' as Address;
const V3 = '0x3333333333333333333333333333333333333333' as Address;
const OTHER_MODULE = '0x4444444444444444444444444444444444444444' as Address;
const SOEUR = '0x5555555555555555555555555555555555555555' as Address;
const TERMS = `0x${'ab'.repeat(32)}` as `0x${string}`;

const v2 = (overrides: Partial<StocksV2Snapshot> = {}): StocksV2Snapshot => ({
  address: V2,
  registered: true,
  moduleEnabled: true,
  debtUsd: 0n,
  paused: false,
  hasPendingWithdrawal: false,
  escrow: [],
  dailyLimitUsd: 5_000_000_000n,
  monthlyLimitUsd: 20_000_000_000n,
  timezoneOffset: 19_800n,
  ...overrides,
});

const snapshot = (overrides: Partial<StocksCoreSnapshot> = {}): StocksCoreSnapshot => ({
  v2: v2(),
  v3: { address: V3, registered: false, moduleEnabled: false },
  modules: [OTHER_MODULE, V2],
  ...overrides,
});

/** Each call's function name, decoded against the ABI its target speaks. */
const calls = (transactions: { to: Address; data: `0x${string}` }[]) =>
  transactions.map(transaction => {
    const abi = transaction.to === SAFE ? Safe_ABI : SolidCashModuleV3_ABI;
    const decoded = decodeFunctionData({ abi, data: transaction.data });
    return { to: transaction.to, functionName: decoded.functionName, args: decoded.args };
  });

describe('stocksStatus', () => {
  it('is on once the Safe is registered and enabled on v3', () => {
    expect(
      stocksStatus(
        snapshot({
          v2: v2({ moduleEnabled: false }),
          v3: { address: V3, registered: true, moduleEnabled: true },
        }),
        false,
      ),
    ).toBe('on');
  });

  it('needs a move for a card live on v2, even after accepting the terms elsewhere', () => {
    expect(stocksStatus(snapshot(), true)).toBe('needs-move');
  });

  it('needs only consent without a v2 card, and is on once accepted', () => {
    const noCard = snapshot({ v2: null, modules: [] });
    expect(stocksStatus(noCard, false)).toBe('needs-consent');
    expect(stocksStatus(noCard, true)).toBe('on');
  });

  it('treats a v2 card the cardholder switched off as nothing to move', () => {
    expect(stocksStatus(snapshot({ v2: v2({ moduleEnabled: false }) }), false)).toBe(
      'needs-consent',
    );
  });
});

describe('stocksBlocker', () => {
  const pending = [{ merchant: 'Uber', amount: '23.40', currency: 'USD' }];

  it('blocks on credit debt first, with the escrow to show', () => {
    const escrow = [{ token: SOEUR, amount: 462_030_000n, symbol: 'soEUR', decimals: 6 }];
    expect(stocksBlocker(snapshot({ v2: v2({ debtUsd: 461_830_000n, escrow }) }), pending)).toEqual(
      { kind: 'credit', debtUsd: 461_830_000n, escrow },
    );
  });

  it('blocks on debt even when the v2 module is off, since the escrow withdrawal would revert', () => {
    expect(
      stocksBlocker(snapshot({ v2: v2({ moduleEnabled: false, debtUsd: 1n }) }), [])?.kind,
    ).toBe('credit');
  });

  it('blocks a paused card', () => {
    expect(stocksBlocker(snapshot({ v2: v2({ paused: true }) }), [])).toEqual({ kind: 'paused' });
  });

  it('blocks on a pending card payment', () => {
    expect(stocksBlocker(snapshot(), pending)).toEqual({ kind: 'pending', payment: pending[0] });
  });

  it('never blocks consent alone', () => {
    expect(stocksBlocker(snapshot({ v2: null }), pending)).toBeNull();
  });

  it('lets a clear card through', () => {
    expect(stocksBlocker(snapshot(), [])).toBeNull();
  });
});

describe('buildStocksTurnOnTransactions', () => {
  it('moves a live v2 card in the spec order', () => {
    const escrow = [{ token: SOEUR, amount: 10n }];
    const result = calls(
      buildStocksTurnOnTransactions(
        SAFE,
        snapshot({ v2: v2({ hasPendingWithdrawal: true, escrow }) }),
        TERMS,
      ),
    );

    expect(result.map(call => call.functionName)).toEqual([
      'cancelCollateralWithdrawal',
      'withdrawCollateral',
      'disableModule',
      'enableModule',
      'registerSafe',
      'acceptTerms',
    ]);
    expect(result[1]).toMatchObject({ to: V2, args: [SOEUR, maxUint256] });
    // v2 sits behind OTHER_MODULE in the list, so that is its predecessor.
    expect(result[2]).toMatchObject({ to: SAFE, args: [OTHER_MODULE, V2] });
    expect(result[3]).toMatchObject({ to: SAFE, args: [V3] });
    expect(result[4]).toMatchObject({
      to: V3,
      args: [5_000_000_000n, 20_000_000_000n, 19_800n],
    });
    expect(result[5]).toMatchObject({ to: V3, args: [TERMS] });
  });

  it('uses the sentinel as predecessor when v2 heads the module list', () => {
    const result = calls(buildStocksTurnOnTransactions(SAFE, snapshot({ modules: [V2] }), TERMS));
    expect(result.find(call => call.functionName === 'disableModule')?.args).toEqual([
      SENTINEL_MODULES,
      V2,
    ]);
  });

  it('skips escrow withdrawals for tokens with nothing in them', () => {
    const result = calls(
      buildStocksTurnOnTransactions(
        SAFE,
        snapshot({ v2: v2({ escrow: [{ token: SOEUR, amount: 0n }] }) }),
        TERMS,
      ),
    );
    expect(result.some(call => call.functionName === 'withdrawCollateral')).toBe(false);
  });

  it('only accepts the terms without a v2 card', () => {
    const result = calls(
      buildStocksTurnOnTransactions(SAFE, snapshot({ v2: null, modules: [] }), TERMS),
    );
    expect(result.map(call => call.functionName)).toEqual(['acceptTerms']);
  });

  it('does not switch a card back on that the cardholder switched off, but frees its escrow', () => {
    const result = calls(
      buildStocksTurnOnTransactions(
        SAFE,
        snapshot({
          v2: v2({ moduleEnabled: false, escrow: [{ token: SOEUR, amount: 5n }] }),
          modules: [OTHER_MODULE],
        }),
        TERMS,
      ),
    );
    expect(result.map(call => call.functionName)).toEqual(['withdrawCollateral', 'acceptTerms']);
  });

  it('does not enable or register v3 twice when half of it is already done', () => {
    const result = calls(
      buildStocksTurnOnTransactions(
        SAFE,
        snapshot({ v3: { address: V3, registered: false, moduleEnabled: true } }),
        TERMS,
      ),
    );
    expect(result.map(call => call.functionName)).toEqual([
      'disableModule',
      'registerSafe',
      'acceptTerms',
    ]);
  });
});

describe('pendingCardPayments', () => {
  it('keeps only pending rows, named by merchant or description', () => {
    expect(
      pendingCardPayments([
        {
          status: 'pending',
          merchant_name: 'Uber',
          description: 'UBER *TRIP',
          amount: '23.40',
          currency: 'USD',
        },
        { status: 'PENDING', description: 'Hotel hold', amount: '200', currency: 'EUR' },
        { status: 'settled', merchant_name: 'Lidl', description: '', amount: '5', currency: 'EUR' },
        {
          status: 'declined',
          merchant_name: 'Shop',
          description: '',
          amount: '9',
          currency: 'USD',
        },
      ]),
    ).toEqual([
      { merchant: 'Uber', amount: '23.40', currency: 'USD' },
      { merchant: 'Hotel hold', amount: '200', currency: 'EUR' },
    ]);
  });
});

describe('settleStatusRead', () => {
  const older = snapshot();
  const newer = snapshot({ v3: { address: V3, registered: true, moduleEnabled: true } });

  it('publishes the latest read', () => {
    expect(settleStatusRead(true, newer, older)).toBe(newer);
  });

  it('keeps what a newer read cached when superseded', () => {
    expect(settleStatusRead(false, older, newer)).toBe(newer);
  });

  it('publishes nothing when superseded and the cache is still empty', () => {
    // The newer read is still pending, or failed: the older snapshot must not be left behind.
    expect(settleStatusRead(false, older, undefined)).toBeNull();
  });
});

describe('isInFlightSettled', () => {
  it('keeps an accepted batch in flight while its nonce is unused', () => {
    expect(isInFlightSettled(7n, 7n)).toBe(false);
  });

  it('settles once the nonce has moved past it', () => {
    expect(isInFlightSettled(7n, 8n)).toBe(true);
  });

  it('settles a record whose nonce never moved once it has expired', () => {
    expect(isInFlightSettled(7n, 7n, IN_FLIGHT_TTL_MS - 1)).toBe(false);
    expect(isInFlightSettled(7n, 7n, IN_FLIGHT_TTL_MS + 1)).toBe(true);
  });
});
