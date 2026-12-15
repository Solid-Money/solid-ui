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

/**
 * Whether the gaps outlasted the quiet retries is decided on the portfolio as it stands after the
 * last refetch, never on gaps reported before it: those would still list a part the refetch just
 * read. When the last refetch settles, the verdict revision moves on and subscribers (the
 * portfolio hook, through `useSyncExternalStore`) render again. Only a report from a render that
 * saw the new revision, and so read the queries as the last refetch left them, settles the
 * verdict; a report from an older render is not.
 */
let verdictRevision = 0;
const verdictListeners = new Set<() => void>();

export const subscribePortfolioVerdict = (listener: () => void): (() => void) => {
  verdictListeners.add(listener);
  return () => {
    verdictListeners.delete(listener);
  };
};

export const getPortfolioVerdictRevision = (): number => verdictRevision;

const requestVerdict = (): number => {
  verdictRevision += 1;
  for (const listener of [...verdictListeners]) {
    try {
      listener();
    } catch {
      // A subscriber's failure must never stop the others from hearing it.
    }
  }
  return verdictRevision;
};

/**
 * A read worth refetching: one that failed, or the wallet read that succeeded with some chains
 * failed (it answers with `failedChainIds`, leaving those chains to their last good read).
 */
export const needsRecovery = (query: Pick<Query, 'queryKey' | 'state'>): boolean => {
  if (!isPortfolioQuery(query)) return false;
  if (query.state.status === 'error') return true;
  if (query.queryKey[0] !== 'tokenBalances') return false;
  const failed = (query.state.data as { failedChainIds?: unknown } | undefined)?.failedChainIds;
  return Array.isArray(failed) && failed.length > 0;
};

type Episode = {
  userId: string;
  /** The gaps when the episode began, for the recovery report. */
  firstGaps: string[];
  gaps: string[];
  startedAt: number;
  attempts: number;
  persisting: boolean;
  /** Set once the last refetch settles: the revision a report must have seen to give the verdict. */
  verdictAt?: number;
  timer?: ReturnType<typeof setTimeout>;
};

let episode: Episode | null = null;
let currentGaps: string[] = [];
/** Whose gaps `currentGaps` are: never another account's. */
let currentGapsUserId: string | undefined;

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
    // No more retries: ask for the portfolio as the last refetch left it (see requestVerdict).
    current.verdictAt = requestVerdict();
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
          { type: 'active', predicate: needsRecovery },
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
 * Whose portfolio is on screen, before its gaps are known (while it loads). Another account's
 * gaps stop being reported and its quiet retries stop at once, so a timing sample taken while
 * the new account loads never carries them.
 */
export const notePortfolioAccount = (userId: string | undefined): void => {
  if (episode && episode.userId !== userId) endEpisode();
  if (currentGapsUserId !== userId) {
    currentGaps = [];
    currentGapsUserId = userId;
  }
};

/**
 * What the portfolio is missing right now, for `userId`. Call whenever the gaps change or the
 * verdict revision does, and only once the portfolio has finished loading (gaps mean nothing
 * while it loads; call {@link notePortfolioAccount} then). `seenRevision` is the verdict revision
 * the render that computed `gaps` read. Idempotent: every screen showing the portfolio may call
 * it with the same gaps.
 */
export const notePortfolioHealth = (
  queryClient: QueryClient,
  userId: string | undefined,
  gaps: readonly string[],
  seenRevision: number = verdictRevision,
): void => {
  notePortfolioAccount(userId);
  if (!userId) return;
  // While the verdict is pending, a report from a render before the last refetch settled is
  // stale, complete or not: it decides nothing and changes nothing.
  if (episode?.verdictAt !== undefined && seenRevision < episode.verdictAt) return;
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
    // Still incomplete as the last refetch left it: the gaps outlasted every quiet retry.
    if (episode.verdictAt !== undefined) {
      episode.verdictAt = undefined;
      onPersisting(episode);
    }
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
  currentGapsUserId = undefined;
  currentGaps = [];
};
