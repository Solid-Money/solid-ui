import {
  gapId,
  getPortfolioGaps,
  isPortfolioQuery,
  notePortfolioHealth,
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
  // Only failed portfolio reads are refetched, never one still loading.
  const [filters] = refetchQueries.mock.calls[0] as unknown as [
    { predicate: (query: unknown) => boolean },
  ];
  expect(
    filters.predicate({ queryKey: ['ethPriceUsd'], state: { status: 'error' } }),
  ).toBe(true);
  expect(
    filters.predicate({ queryKey: ['ethPriceUsd'], state: { status: 'pending' } }),
  ).toBe(false);
  expect(
    filters.predicate({ queryKey: ['cardTransactions'], state: { status: 'error' } }),
  ).toBe(false);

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
