import {
  gapId,
  getPortfolioGaps,
  getPortfolioVerdictRevision,
  isPortfolioQuery,
  needsRecovery,
  notePortfolioAccount,
  notePortfolioHealth,
  RECOVERY_DELAYS_MS,
  resetPortfolioHealth,
  subscribePortfolioVerdict,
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
  const verdictRequested = jest.fn();
  const unsubscribe = subscribePortfolioVerdict(verdictRequested);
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

  // The verdict waits for the portfolio as the last refetch left it: subscribers are asked to
  // render again, and a report from a render before that settles nothing.
  expect(verdictRequested).toHaveBeenCalledTimes(1);
  const revision = getPortfolioVerdictRevision();
  notePortfolioHealth(queryClient, 'u1', ['credit', 'savings.eth.price'], revision - 1);
  jest.advanceTimersByTime(60 * 60 * 1000);
  expect(issue).not.toHaveBeenCalled();

  // The last refetch failed: the render after it still has both gaps.
  notePortfolioHealth(queryClient, 'u1', ['credit', 'savings.eth.price'], revision);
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

  // Reported once, however many screens report the same gaps afterwards.
  notePortfolioHealth(queryClient, 'u1', ['credit', 'savings.eth.price'], revision);
  expect(issue).toHaveBeenCalledTimes(1);

  notePortfolioHealth(queryClient, 'u1', [], revision);
  expect(getPortfolioGaps()).toEqual([]);
  expect(event).toHaveBeenLastCalledWith(
    'portfolio_recovered',
    expect.objectContaining({ gaps: 'credit,savings.eth.price', after_persisting: true }),
  );
  unsubscribe();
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
  const revision = getPortfolioVerdictRevision();
  // However late React commits it, a render from before the last refetch decides nothing...
  notePortfolioHealth(queryClient, 'u1', ['savings.eth.price'], revision - 1);
  jest.advanceTimersByTime(60 * 60 * 1000);
  expect(issue).not.toHaveBeenCalled();
  // ...and the first render after it, which read the price, ends the episode as recovered.
  notePortfolioHealth(queryClient, 'u1', [], revision);

  expect(issue).not.toHaveBeenCalled();
  expect(event).toHaveBeenLastCalledWith(
    'portfolio_recovered',
    expect.objectContaining({ after_persisting: false }),
  );
});

it('ignores a stale complete report while the verdict is pending', async () => {
  notePortfolioHealth(queryClient, 'u1', ['credit']);
  for (const delay of RECOVERY_DELAYS_MS) {
    jest.advanceTimersByTime(delay);
    await flush();
  }
  const revision = getPortfolioVerdictRevision();
  // A render from before the last refetch reports complete, late: it must not end the episode.
  notePortfolioHealth(queryClient, 'u1', [], revision - 1);
  expect(event).not.toHaveBeenCalledWith('portfolio_recovered', expect.anything());
  expect(getPortfolioGaps()).toEqual(['credit']);

  // The render after the last (failed) refetch still has the gap: persisting, not a new episode.
  notePortfolioHealth(queryClient, 'u1', ['credit'], revision);
  expect(issue).toHaveBeenCalledTimes(1);
  expect(event).toHaveBeenLastCalledWith(
    'portfolio_incomplete',
    expect.objectContaining({ phase: 'persisting' }),
  );
  expect(event.mock.calls.filter(([, props]) => props.phase === 'detected')).toHaveLength(1);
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
