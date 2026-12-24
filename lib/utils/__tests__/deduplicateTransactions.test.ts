/// <reference types="jest" />
import { ActivityEvent, TransactionStatus, TransactionType } from '@/lib/types';
import { deduplicateTransactions, findSavingsSibling } from '@/lib/utils/deduplicateTransactions';

function makeActivity(overrides: Partial<ActivityEvent> = {}): ActivityEvent {
  return {
    clientTxId: 'tx-1',
    type: TransactionType.DEPOSIT,
    status: TransactionStatus.SUCCESS,
    amount: '1.5',
    symbol: 'USDC',
    timestamp: '1781426763',
    title: 'Deposit USDC',
    ...overrides,
  } as ActivityEvent;
}

const HASH_A = '0xaaa1111111111111111111111111111111111111111111111111111111111111';
const HASH_B = '0xbbb2222222222222222222222222222222222222222222222222222222222222';

// The rows are matched through an identifier index rather than a scan over every
// row already kept, so each route into that index needs its own case.
describe('deduplicateTransactions — identifier matching', () => {
  it('collapses rows sharing a tx hash, whatever the casing', () => {
    const result = deduplicateTransactions([
      makeActivity({ clientTxId: 'a', hash: HASH_A }),
      makeActivity({ clientTxId: 'b', hash: HASH_A.toUpperCase() }),
    ]);

    expect(result).toHaveLength(1);
  });

  it('collapses a hash against the other row’s metadata.txHash', () => {
    const result = deduplicateTransactions([
      makeActivity({ clientTxId: 'a', hash: HASH_A }),
      makeActivity({ clientTxId: 'b', metadata: { txHash: HASH_A } }),
    ]);

    expect(result).toHaveLength(1);
  });

  it('collapses a hash against the other row’s userOpHash', () => {
    const result = deduplicateTransactions([
      makeActivity({ clientTxId: 'a', userOpHash: HASH_A }),
      makeActivity({ clientTxId: 'b', hash: HASH_A }),
    ]);

    expect(result).toHaveLength(1);
  });

  it('collapses a hash against the other row’s clientTxId', () => {
    const result = deduplicateTransactions([
      makeActivity({ clientTxId: HASH_A }),
      makeActivity({ clientTxId: 'b', hash: HASH_A }),
    ]);

    expect(result).toHaveLength(1);
  });

  it('collapses rows sharing only a userOpHash', () => {
    const result = deduplicateTransactions([
      makeActivity({ clientTxId: 'a', userOpHash: HASH_A }),
      makeActivity({ clientTxId: 'b', userOpHash: HASH_A }),
    ]);

    expect(result).toHaveLength(1);
  });

  it('leaves rows with no identifier in common alone', () => {
    const result = deduplicateTransactions([
      makeActivity({ clientTxId: 'a', hash: HASH_A }),
      makeActivity({ clientTxId: 'b', hash: HASH_B }),
    ]);

    expect(result).toHaveLength(2);
  });

  it('folds a _savings step into its deposit row, even with an overlapping hash', () => {
    // Different dedup keys, overlapping hashes: the first pass must not merge them
    // by whichever has a hash; the deposit-sibling pass keeps the deposit row.
    const result = deduplicateTransactions([
      makeActivity({ clientTxId: 'dep-1', hash: HASH_A }),
      makeActivity({ clientTxId: 'dep-1_savings', hash: HASH_B, metadata: { txHash: HASH_A } }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].clientTxId).toBe('dep-1');
  });

  it('keeps the deposit row when the pair resolves to one dedup key, whichever comes first', () => {
    // With no hash on either row the shared userOpHash *is* the dedup key.
    const savingsFirst = deduplicateTransactions([
      makeActivity({ clientTxId: 'dep-1_savings', userOpHash: HASH_A }),
      makeActivity({ clientTxId: 'dep-1', userOpHash: HASH_A }),
    ]);
    const depositFirst = deduplicateTransactions([
      makeActivity({ clientTxId: 'dep-1', userOpHash: HASH_A }),
      makeActivity({ clientTxId: 'dep-1_savings', userOpHash: HASH_A }),
    ]);

    expect(savingsFirst.map(tx => tx.clientTxId)).toEqual(['dep-1']);
    expect(depositFirst.map(tx => tx.clientTxId)).toEqual(['dep-1']);
  });

  it('still collapses a _card sibling that shares no hash at all', () => {
    const result = deduplicateTransactions([
      makeActivity({ clientTxId: 'trk-1_card', userOpHash: HASH_B }),
      makeActivity({ clientTxId: 'trk-1', hash: HASH_A }),
    ]);

    expect(result).toHaveLength(1);
    expect(result[0].clientTxId).toBe('trk-1');
  });
});

describe('deduplicateTransactions — card-funding SEND rows', () => {
  const cardAddress = '0x9e852a0d1bd9738d52b90a5e907138575822d69e';

  const send = makeActivity({
    clientTxId: 'send-1',
    type: TransactionType.SEND,
    hash: HASH_A,
    toAddress: cardAddress,
    timestamp: '1781426763',
  });

  it('drops the SEND when a bridge deposit funds the same address minutes apart', () => {
    const bridge = makeActivity({
      clientTxId: 'bridge-1',
      type: TransactionType.BRIDGE_DEPOSIT,
      hash: HASH_B,
      toAddress: cardAddress,
      timestamp: '1781426800',
    });

    const result = deduplicateTransactions([send, bridge]);

    expect(result.map(tx => tx.clientTxId)).toEqual(['bridge-1']);
  });

  it('keeps the SEND when the bridge deposit is outside the window', () => {
    const bridge = makeActivity({
      clientTxId: 'bridge-1',
      type: TransactionType.BRIDGE_DEPOSIT,
      hash: HASH_B,
      toAddress: cardAddress,
      timestamp: '1781430000',
    });

    expect(deduplicateTransactions([send, bridge])).toHaveLength(2);
  });

  it('keeps the SEND when the bridge deposit went somewhere else', () => {
    const bridge = makeActivity({
      clientTxId: 'bridge-1',
      type: TransactionType.BRIDGE_DEPOSIT,
      hash: HASH_B,
      toAddress: '0x0000000000000000000000000000000000000dead',
      timestamp: '1781426800',
    });

    expect(deduplicateTransactions([send, bridge])).toHaveLength(2);
  });
});

describe('deduplicateTransactions — Fuse→Ethereum withdraw flow', () => {
  const safe = '0x1111111111111111111111111111111111111111';

  const bridge = makeActivity({
    clientTxId: 'bridge-1',
    type: TransactionType.BRIDGE_DEPOSIT,
    hash: HASH_A,
    fromAddress: safe,
    amount: '10',
    timestamp: '1781426763',
  });

  it('hides the bridge leg when its withdraw counterpart exists', () => {
    const withdraw = makeActivity({
      clientTxId: 'withdraw-1',
      type: TransactionType.WITHDRAW,
      hash: HASH_B,
      fromAddress: safe,
      amount: '10',
      timestamp: '1781427763',
    });

    expect(deduplicateTransactions([bridge, withdraw]).map(tx => tx.clientTxId)).toEqual([
      'withdraw-1',
    ]);
  });

  it('keeps the bridge leg when the amounts differ', () => {
    const withdraw = makeActivity({
      clientTxId: 'withdraw-1',
      type: TransactionType.WITHDRAW,
      hash: HASH_B,
      fromAddress: safe,
      amount: '11',
      timestamp: '1781427763',
    });

    expect(deduplicateTransactions([bridge, withdraw])).toHaveLength(2);
  });
});

describe('deduplicateTransactions — cost', () => {
  // This used to compare every incoming row against every row already kept,
  // which at the store's 500-event cap meant ~125k comparisons — and it ran on
  // every render of the activity list, in every mounted copy of it. The budget
  // is far above what the indexed version needs (single-digit ms) and far below
  // what the old scan took, so a regression here fails loudly.
  it('handles a full history well inside a frame budget', () => {
    const history = Array.from({ length: 1000 }, (_, index) => {
      const hex = index.toString(16).padStart(6, '0');
      return makeActivity({
        clientTxId: `tracking-${hex}`,
        type: index % 5 === 0 ? TransactionType.SEND : TransactionType.DEPOSIT,
        hash: `0x${hex.repeat(10)}`,
        userOpHash: `0x${hex.repeat(10)}ff`,
        toAddress: `0x${(index % 7).toString().repeat(40)}`,
        fromAddress: `0x${(index % 3).toString().repeat(40)}`,
        timestamp: String(1781426763 - index * 900),
      });
    });

    const start = performance.now();
    const result = deduplicateTransactions(history);
    const elapsed = performance.now() - start;

    expect(result).toHaveLength(1000);
    expect(elapsed).toBeLessThan(150);
  });
});

/**
 * One row per deposit: Mark's Nov 27 savings deposit showed "Deposit USDC" and "Deposit soUSD to
 * Savings" for the same 2,795.41 USDC, and the same goes for every vault.
 */
describe('deduplicateTransactions — one row per deposit', () => {
  const deposit = makeActivity({
    clientTxId: 'mwzdyj3l-z3y6upcl',
    title: 'Deposit USDC',
    amount: '2795.409097',
    hash: HASH_A,
  });
  const savings = makeActivity({
    clientTxId: 'mwzdyj3l-z3y6upcl_savings',
    title: 'Deposit soUSD to Savings',
    amount: '2561.470038',
    symbol: 'soUSD',
    hash: HASH_B,
  });

  it.each([
    ['soUSD', 'Deposit soUSD to Savings'],
    ['soEURC', 'Deposit soEURC to Savings'],
    ['soETH', 'Deposit soETH to Savings'],
    ['soFUSE', 'Deposit soFUSE to Savings'],
  ])('shows a %s savings deposit once, as the deposit row', (symbol, title) => {
    const result = deduplicateTransactions([deposit, { ...savings, symbol, title }]);

    expect(result.map(tx => tx.clientTxId)).toEqual(['mwzdyj3l-z3y6upcl']);
  });

  it('keeps a _savings row when its deposit row is not in the list', () => {
    const result = deduplicateTransactions([savings]);

    expect(result.map(tx => tx.clientTxId)).toEqual(['mwzdyj3l-z3y6upcl_savings']);
  });

  it('finds the hidden _savings row for the deposit row’s detail screen', () => {
    expect(findSavingsSibling(deposit, [deposit, savings])).toBe(savings);
    expect(findSavingsSibling(savings, [deposit, savings])).toBeUndefined();
    expect(findSavingsSibling(deposit, [deposit])).toBeUndefined();
  });

  it('shows a cross-chain swap once, not again as the transfer that delivered it', () => {
    const swap = makeActivity({
      clientTxId: 'mwwhfumm-lpd84sf1',
      type: TransactionType.SWAP,
      title: 'Swap EURC for USDC(Stargate)',
      hash: HASH_A,
      metadata: { destinationTxHash: HASH_B.toUpperCase() },
    });
    const delivered = makeActivity({
      clientTxId: `blockscout_122_${HASH_B}_incoming`,
      type: TransactionType.RECEIVE,
      title: 'Receive USDC.E',
      hash: HASH_B,
    });

    const result = deduplicateTransactions([swap, delivered]);

    expect(result.map(tx => tx.clientTxId)).toEqual(['mwwhfumm-lpd84sf1']);
  });

  it('keeps an incoming transfer that no swap in the list delivered', () => {
    const received = makeActivity({
      clientTxId: `blockscout_122_${HASH_B}_incoming`,
      type: TransactionType.RECEIVE,
      hash: HASH_B,
    });

    expect(deduplicateTransactions([received])).toHaveLength(1);
  });
});
