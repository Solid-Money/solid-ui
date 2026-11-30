import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { devLog } from '@/lib/telemetry/devLog';

import type { Query, QueryClient } from '@tanstack/react-query';

/**
 * Portfolio health: the parts of a user's balance that could not be read, and what is done
 * about them. Users are never told; developers are.
 *
 * The home and Assets screens show what loaded and say nothing about what didn't — no
 * "balances unavailable", no Retry. Instead, while any part is missing:
 *
 *  - the failed reads are refetched quietly on a backoff ({@link RECOVERY_DELAYS_MS}), on top
 *    of each query's own polling and React Query's own retries;
 *  - the missing parts ("gaps", see {@link gapId}) go to Amplitude when first seen and when they
 *    clear, to GlitchTip when they outlast every quiet retry, and into the next launch or
 *    return timing sample (lib/homeLoadTiming), which the accounts service logs as an
 *    `[AppPerf]` line (Grafana) and the admin portal shows per user.
 *
 * Module state, not React state: every screen that reads the portfolio reports the same gaps,
 * and one schedule serves them all.
 */

/** The query families the portfolio is built from, by the first element of their key. */
export const PORTFOLIO_QUERY_FAMILIES: ReadonlySet<string> = new Set([
  'tokenBalances',
  'vault',
  'vaultExchangeRate',
  'ethPriceUsd',
  'fusePriceUsd',
  'btcPriceUsd',
  'eurcPriceUsd',
  'portfolioCustody',
  'tierMembership',
  'cardStatus',
  'cardDetails',
  'cardBalance',
  'cardSpendRegistration',
  'baseWithdrawRequest',
]);

export const isPortfolioQuery = (query: Pick<Query, 'queryKey'>): boolean => {
  const family = query.queryKey[0];
  return typeof family === 'string' && PORTFOLIO_QUERY_FAMILIES.has(family);
};

/** The longest gap id, and the most gaps one report carries (the rest are counted). */
export const MAX_GAP_LENGTH = 64;
export const MAX_REPORTED_GAPS = 16;

/**
 * A gap id: dot-separated parts, each cut down to letters, digits and `_:-`, so it is a valid
 * identifier for the app-performance endpoint and safe in a log line. `gapId('savings', 'eth',
 * 'price')` → `savings.eth.price`; `gapId('unpriced', 'USD₮')` → `unpriced.USD_`.
 */
export const gapId = (...parts: (string | number)[]): string =>
  parts
    .map(part => String(part).replace(/[^A-Za-z0-9_:-]/g, '_') || '_')
    .join('.')
    .slice(0, MAX_GAP_LENGTH);

/** Quiet refetches of the failed reads, measured from when the gap was first seen. */
export const RECOVERY_DELAYS_MS: readonly number[] = [5_000, 15_000, 45_000, 120_000, 300_000];

type Episode = {
  userId: string;
  /** The gaps when the episode began, for the recovery report. */
  firstGaps: string[];
  gaps: string[];
  startedAt: number;
  attempts: number;
  persisting: boolean;
  timer?: ReturnType<typeof setTimeout>;
};

let episode: Episode | null = null;
let currentGaps: string[] = [];

const gapProperties = (gaps: readonly string[]) => ({
  gaps: gaps.slice(0, MAX_REPORTED_GAPS).join(','),
  gap_count: gaps.length,
});

/** The gaps the portfolio last reported (empty when complete or unknown), for timing samples. */
export const getPortfolioGaps = (): string[] => currentGaps.slice(0, MAX_REPORTED_GAPS);

const endEpisode = () => {
  if (episode?.timer) clearTimeout(episode.timer);
  episode = null;
};

const onPersisting = (current: Episode) => {
  current.persisting = true;
  const durationMs = Date.now() - current.startedAt;
  devLog.issue('Portfolio incomplete after background retries', {
    level: 'warning',
    tags: { type: 'portfolio_incomplete', portfolio_gaps: current.gaps.join(',') },
    extra: {
      gaps: current.gaps,
      firstGaps: current.firstGaps,
      attempts: current.attempts,
      durationMs,
    },
    // One issue per combination of missing parts, however many users and sessions hit it.
    fingerprint: ['portfolio_incomplete', ...current.gaps.slice(0, MAX_REPORTED_GAPS)],
  });
  devLog.event(TRACKING_EVENTS.PORTFOLIO_INCOMPLETE, {
    phase: 'persisting',
    ...gapProperties(current.gaps),
    attempts: current.attempts,
    duration_ms: durationMs,
  });
};

const schedule = (queryClient: QueryClient, current: Episode) => {
  const delay = RECOVERY_DELAYS_MS[current.attempts];
  if (delay === undefined) {
    onPersisting(current);
    return;
  }
  const elapsed = Date.now() - current.startedAt;
  current.timer = setTimeout(
    () => {
      if (episode !== current) return;
      current.attempts += 1;
      let refetch: Promise<unknown>;
      try {
        // Only reads that failed: one still loading or already fine is left to its own polling.
        refetch = queryClient.refetchQueries(
          {
            type: 'active',
            predicate: query => isPortfolioQuery(query) && query.state.status === 'error',
          },
          { cancelRefetch: false },
        );
      } catch {
        refetch = Promise.resolve();
      }
      refetch
        .catch(() => {
          // A refetch that fails again is the next attempt's to retry.
        })
        .finally(() => {
          if (episode === current) schedule(queryClient, current);
        });
    },
    Math.max(0, delay - elapsed),
  );
};

/**
 * What the portfolio is missing right now, for `userId`. Call whenever the gaps change, and only
 * once the portfolio has finished loading (gaps mean nothing while it loads). Idempotent: every
 * screen showing the portfolio may call it with the same gaps.
 */
export const notePortfolioHealth = (
  queryClient: QueryClient,
  userId: string | undefined,
  gaps: readonly string[],
): void => {
  if (episode && episode.userId !== userId) endEpisode();
  if (!userId) {
    currentGaps = [];
    return;
  }
  const sorted = [...new Set(gaps)].sort();
  currentGaps = sorted;

  if (!sorted.length) {
    if (!episode) return;
    const recovered = episode;
    endEpisode();
    devLog.event(TRACKING_EVENTS.PORTFOLIO_RECOVERED, {
      ...gapProperties(recovered.firstGaps),
      attempts: recovered.attempts,
      duration_ms: Date.now() - recovered.startedAt,
      after_persisting: recovered.persisting,
    });
    return;
  }

  if (episode) {
    // The schedule keeps its place: a gap set that keeps changing must not keep restarting it.
    if (episode.gaps.join(',') !== sorted.join(',')) {
      devLog.breadcrumb('portfolio', 'Portfolio gaps changed', { gaps: sorted });
    }
    episode.gaps = sorted;
    return;
  }

  episode = {
    userId,
    firstGaps: sorted,
    gaps: sorted,
    startedAt: Date.now(),
    attempts: 0,
    persisting: false,
  };
  devLog.breadcrumb('portfolio', 'Portfolio incomplete', { gaps: sorted });
  devLog.event(TRACKING_EVENTS.PORTFOLIO_INCOMPLETE, {
    phase: 'detected',
    ...gapProperties(sorted),
  });
  schedule(queryClient, episode);
};

/** Tests only. */
export const resetPortfolioHealth = (): void => {
  endEpisode();
  currentGaps = [];
};
