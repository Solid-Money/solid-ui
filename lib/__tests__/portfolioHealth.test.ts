import {
  gapId,
  getPortfolioGaps,
  isPortfolioQuery,
  needsRecovery,
  notePortfolioAccount,
  notePortfolioHealth,
  PERSISTING_SETTLE_MS,
  RECOVERY_DELAYS_MS,
  resetPortfolioHealth,
} from '@/lib/portfolioHealth';
import { installDevLogSink } from '@/lib/telemetry/devLog';

import type { QueryClient } from '@tanstack/react-query';

const event = jest.fn();
const issue = jest.fn();
const breadcrumb = jest.fn();
const refetchQueries = jest.fn(() => Promise.resolve());
const queryClient = { refetchQueries } as unknown as QueryClient;

const flush = async () => {
  // The refetch's promise chain schedules the next attempt.
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  installDevLogSink({ event, issue, breadcrumb });
});
afterEach(() => {
  resetPortfolioHealth();
  installDevLogSink(null);
  jest.useRealTimers();
});

it('builds identifier-safe gap ids', () => {
  expect(gapId('savings', 'eth', 'price')).toBe('savings.eth.price');
  expect(gapId('wallet', 'chain', 8453)).toBe('wallet.chain.8453');
  expect(gapId('unpriced', 'USD₮ (old)')).toBe('unpriced.USD___old_');
  expect(gapId('unpriced', '')).toBe('unpriced._');
  expect(gapId('unpriced', 'X'.repeat(100))).toHaveLength(64);
});

it('recognises the queries the portfolio is built from', () => {
  expect(isPortfolioQuery({ queryKey: ['ethPriceUsd'] })).toBe(true);
  expect(isPortfolioQuery({ queryKey: ['portfolioCustody', 'credit', 'u1'] })).toBe(true);
  expect(isPortfolioQuery({ queryKey: ['cardTransactions'] })).toBe(false);
  expect(isPortfolioQuery({ queryKey: [{ scope: 'x' }] })).toBe(false);
});

it('reports gaps once, retries the failed reads quietly, then flags what persists', async () => {
  notePortfolioHealth(queryClient, 'u1', ['savings.eth.price', 'credit']);
  // Every screen reports the same gaps: still one episode.
  notePortfolioHealth(queryClient, 'u1', ['credit', 'savings.eth.price']);

  expect(getPortfolioGaps()).toEqual(['credit', 'savings.eth.price']);
  expect(event).toHaveBeenCalledTimes(1);
  expect(event).toHaveBeenCalledWith('portfolio_incomplete', {
    phase: 'detected',
    gaps: 'credit,savings.eth.price',
    gap_count: 2,
  });

  for (const delay of RECOVERY_DELAYS_MS) {
    expect(refetchQueries).toHaveBeenCalledTimes(RECOVERY_DELAYS_MS.indexOf(delay));
    jest.advanceTimersByTime(delay);
    await flush();
  }
  expect(refetchQueries).toHaveBeenCalledTimes(RECOVERY_DELAYS_MS.length);
  expect(refetchQueries.mock.calls[0]).toEqual([
    { type: 'active', predicate: needsRecovery },
    { cancelRefetch: false },
  ]);

  // Decided on the state the last refetch left, not at once.
  expect(issue).not.toHaveBeenCalled();
  jest.advanceTimersByTime(PERSISTING_SETTLE_MS);
  expect(issue).toHaveBeenCalledTimes(1);
  expect(issue).toHaveBeenCalledWith(
    'Portfolio incomplete after background retries',
    expect.objectContaining({
      level: 'warning',
      fingerprint: ['portfolio_incomplete', 'credit', 'savings.eth.price'],
    }),
  );
  expect(event).toHaveBeenLastCalledWith(
    'portfolio_incomplete',
    expect.objectContaining({ phase: 'persisting', attempts: RECOVERY_DELAYS_MS.length }),
  );

  notePortfolioHealth(queryClient, 'u1', []);
  expect(getPortfolioGaps()).toEqual([]);
  expect(event).toHaveBeenLastCalledWith(
    'portfolio_recovered',
    expect.objectContaining({ gaps: 'credit,savings.eth.price', after_persisting: true }),
  );
});

it('refetches failed reads and a wallet read that left chains unread, nothing else', () => {
  const query = (queryKey: unknown[], status: string, data?: unknown) =>
    ({ queryKey, state: { status, data } }) as never;
  expect(needsRecovery(query(['ethPriceUsd'], 'error'))).toBe(true);
  expect(needsRecovery(query(['ethPriceUsd'], 'pending'))).toBe(false);
  expect(needsRecovery(query(['ethPriceUsd'], 'success', '1600'))).toBe(false);
  expect(needsRecovery(query(['cardTransactions'], 'error'))).toBe(false);
  expect(
    needsRecovery(query(['tokenBalances', '0xabc'], 'success', { failedChainIds: [8453] })),
  ).toBe(true);
  expect(needsRecovery(query(['tokenBalances', '0xabc'], 'success', { failedChainIds: [] }))).toBe(
    false,
  );
});

it('does not call gaps persistent when the last refetch closed them', async () => {
  notePortfolioHealth(queryClient, 'u1', ['savings.eth.price']);
  for (const delay of RECOVERY_DELAYS_MS) {
    jest.advanceTimersByTime(delay);
    await flush();
  }
  // The last refetch read the price; the portfolio reports that after React commits it.
  notePortfolioHealth(queryClient, 'u1', []);
  jest.advanceTimersByTime(PERSISTING_SETTLE_MS);

  expect(issue).not.toHaveBeenCalled();
  expect(event).toHaveBeenLastCalledWith(
    'portfolio_recovered',
    expect.objectContaining({ after_persisting: false }),
  );
});

it('forgets the previous account as soon as another one starts loading', async () => {
  notePortfolioHealth(queryClient, 'u1', ['credit']);
  expect(getPortfolioGaps()).toEqual(['credit']);

  notePortfolioAccount('u2');
  expect(getPortfolioGaps()).toEqual([]);
  jest.advanceTimersByTime(60 * 60 * 1000);
  await flush();
  expect(refetchQueries).not.toHaveBeenCalled();

  // The same account loading again keeps its own gaps.
  notePortfolioHealth(queryClient, 'u2', ['lock']);
  notePortfolioAccount('u2');
  expect(getPortfolioGaps()).toEqual(['lock']);
});

it('stops retrying as soon as the balance is complete again', async () => {
  notePortfolioHealth(queryClient, 'u1', ['wallet.chain.8453']);
  jest.advanceTimersByTime(RECOVERY_DELAYS_MS[0]);
  await flush();
  notePortfolioHealth(queryClient, 'u1', []);
  jest.advanceTimersByTime(60 * 60 * 1000);
  await flush();

  expect(refetchQueries).toHaveBeenCalledTimes(1);
  expect(issue).not.toHaveBeenCalled();
  expect(event).toHaveBeenLastCalledWith(
    'portfolio_recovered',
    expect.objectContaining({ attempts: 1, after_persisting: false }),
  );
});

it('drops an episode when the account changes, without reporting it as recovered', () => {
  notePortfolioHealth(queryClient, 'u1', ['credit']);
  notePortfolioHealth(queryClient, 'u2', []);
  jest.advanceTimersByTime(60 * 60 * 1000);

  expect(refetchQueries).not.toHaveBeenCalled();
  expect(event).toHaveBeenCalledTimes(1);
  expect(getPortfolioGaps()).toEqual([]);
});

it('says nothing at all for a complete balance', () => {
  notePortfolioHealth(queryClient, 'u1', []);
  jest.advanceTimersByTime(60 * 60 * 1000);
  expect(event).not.toHaveBeenCalled();
  expect(issue).not.toHaveBeenCalled();
  expect(refetchQueries).not.toHaveBeenCalled();
});
