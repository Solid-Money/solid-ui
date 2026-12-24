import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { minutesToMilliseconds, secondsToMilliseconds } from 'date-fns';

import {
  activateTierTrial,
  claimYieldBoost,
  fetchPointsProgram,
  fetchReferralSummary,
  fetchReferralV4Summary,
  fetchRewardsConfig,
  fetchRewardsUserData,
  fetchTierBenefits,
  fetchYieldBoostSummary,
  optInToRewards,
} from '@/lib/api';
import { refreshRewardsAfterSavings } from '@/lib/refreshRewardsAfterSavings';
import { MainCurrency, RewardsUserData, YieldBoostSummary } from '@/lib/types';
import { isAnyHTTPError, withRefreshToken } from '@/lib/utils';
import { selectedRewardsUserId, useRewardsUpgradeStore } from '@/store/useRewardsUpgradeStore';
import { useUserStore } from '@/store/useUserStore';

import { cardDetailsQueryOptions } from './cardDetailsQueryOptions';

const REWARDS = 'rewards';

// The rewards/referral endpoints return per-user data but are authenticated
// purely by the session — the URL carries no address and getJWTToken() is null
// on web (cookie auth). That means every account hits the exact same query key,
// so after switching wallets React Query serves the previous wallet's cached
// rewards/points to the new one until gcTime expires (the cross-account leak
// seen on web). Scoping the key by the selected user id isolates each account's
// cache, mirroring how the rest of the app keys user data by safeAddress/userId.
const useSelectedUserId = () =>
  useUserStore(state => state.users.find(user => user.selected)?.userId);

/**
 * Referral summary.
 *
 * `refetchInterval` lets the referral screen poll while a reward is settling —
 * the countdown has run out but the payout sweep hasn't reported PAID yet — so
 * the row flips to Completed on its own instead of leaving the user staring at
 * an expired timer and opening a support ticket.
 */
export const useReferralSummary = (options?: { refetchInterval?: number | false }) => {
  const userId = useSelectedUserId();
  return useQuery({
    queryKey: [REWARDS, 'referralSummary', userId],
    queryFn: async () => {
      return await withRefreshToken(() => fetchReferralSummary());
    },
    staleTime: secondsToMilliseconds(30),
    gcTime: secondsToMilliseconds(300),
    refetchInterval: options?.refetchInterval ?? false,
  });
};

/**
 * A 4xx is an answer — the endpoint is not deployed yet (404), or this user
 * cannot have it — and asking again will not change it. Anything else gets one
 * more try.
 */
const retryUnlessClientError = (failureCount: number, error: unknown) =>
  !isAnyHTTPError(error, [400, 401, 403, 404, 405, 410, 422]) && failureCount < 1;

/**
 * Referral program v4.
 *
 * Doubles as the program's switch: until this answers with
 * `terms.enabled === true` the app keeps today's referral modal, so a failure —
 * a 404 while the endpoint is not deployed, a network error — reads as "off".
 * That is also why it never toasts and gives up on a 4xx straight away: nobody
 * should see an error, or wait through retries, for a program they cannot see.
 */
export const useReferralV4Summary = (options?: { enabled?: boolean }) => {
  const userId = useSelectedUserId();
  return useQuery({
    queryKey: [REWARDS, 'referralV4Summary', userId],
    queryFn: () => withRefreshToken(() => fetchReferralV4Summary()),
    enabled: !!userId && options?.enabled !== false,
    staleTime: secondsToMilliseconds(30),
    gcTime: secondsToMilliseconds(300),
    retry: retryUnlessClientError,
    meta: { errorToast: false },
  });
};

/**
 * The points program for the account a query key names. The request carries
 * whichever account is selected when it runs, so it is refused when that is
 * not the key's account, before and after: a reply for another account is
 * never cached under this one's key.
 */
export const fetchPointsProgramFor = async (userId: string | undefined) => {
  if (!userId || selectedRewardsUserId() !== userId) throw new AccountChangedError();
  const program = await withRefreshToken(() => fetchPointsProgram());
  if (selectedRewardsUserId() !== userId) throw new AccountChangedError();
  return program;
};

/** The selected account changed while a per-account request was out. */
export class AccountChangedError extends Error {
  constructor() {
    super('Account changed');
    this.name = 'AccountChangedError';
  }
}

/**
 * How the signed-in user earns points: the points season (if any) and its
 * rates, or the Season 1 rates while no season is live.
 *
 * A failure — a 404 from a backend without seasons, a network error — reads as
 * "no season info", so callers fall back to what they showed before. That is
 * also why it never toasts and gives up on a 4xx straight away.
 */
export const usePointsProgram = (options?: { enabled?: boolean }) => {
  const userId = useSelectedUserId();
  return useQuery({
    queryKey: [REWARDS, 'pointsProgram', userId],
    queryFn: () => fetchPointsProgramFor(userId),
    enabled: !!userId && options?.enabled !== false,
    staleTime: secondsToMilliseconds(60),
    gcTime: secondsToMilliseconds(300),
    retry: retryUnlessClientError,
    meta: { errorToast: false },
  });
};

export const useRewardsUserData = (options?: {
  refetchInterval?: number | false;
  enabled?: boolean;
}) => {
  const userId = useSelectedUserId();
  const hasConfirmedTier = useRewardsUpgradeStore(
    state => state.userId === userId && !!state.confirmed,
  );
  return useQuery({
    queryKey: [REWARDS, 'userData', userId],
    queryFn: async () => {
      const session = useRewardsUpgradeStore.getState().session;
      const assertAccount = () => {
        if (
          !userId ||
          userId !== selectedRewardsUserId() ||
          session !== useRewardsUpgradeStore.getState().session
        )
          throw new Error('Rewards account changed');
      };
      assertAccount();
      const data = await withRefreshToken(() => {
        assertAccount();
        return fetchRewardsUserData();
      });
      assertAccount();
      useRewardsUpgradeStore.getState().observe(userId!, session, data);
      return data;
    },
    enabled: !!userId && options?.enabled !== false,
    refetchInterval: options?.refetchInterval ?? false,
    // A cached response from an earlier account session cannot establish this
    // session's baseline. Switching back must fetch even within staleTime.
    staleTime: hasConfirmedTier ? secondsToMilliseconds(30) : 0,
    gcTime: secondsToMilliseconds(300),
  });
};

export const useTierBenefits = ({ enabled = true }: { enabled?: boolean } = {}) => {
  // A euro cardholder's caps are in euros, so the comparison is asked for in their main currency.
  // Read off the card details already cached for the card screens; dollars until they answer.
  const userId = useSelectedUserId();
  const { data: cardDetails } = useQuery(cardDetailsQueryOptions(userId));
  const currency: MainCurrency = cardDetails?.main_currency === 'EUR' ? 'EUR' : 'USD';

  return useQuery({
    queryKey: [REWARDS, 'tierBenefits', currency],
    queryFn: () => fetchTierBenefits(currency),
    enabled,
    staleTime: secondsToMilliseconds(60),
  });
};

export const useRewardsConfig = () => {
  return useQuery({
    queryKey: [REWARDS, 'config'],
    queryFn: fetchRewardsConfig,
    staleTime: minutesToMilliseconds(5),
  });
};

export const useOptInToRewards = () => {
  const queryClient = useQueryClient();
  const userId = useSelectedUserId();
  return useMutation({
    mutationFn: async () => await withRefreshToken(() => optInToRewards()),
    onSuccess: (data: RewardsUserData) => {
      // Write to the user-scoped key so the rewards screen reads it back.
      queryClient.setQueryData([REWARDS, 'userData', userId], data);
      void queryClient.invalidateQueries({ queryKey: [REWARDS] });
    },
  });
};

/**
 * Start the tier trial the user has been given — an admin gift today, the
 * welcome offer once that ships.
 *
 * The response carries the new tier, and writing it to the same key the rewards
 * screen reads is what fires the upgrade celebration: `observe` compares the
 * tier against the one it last saw, so painting the activated tier here shows
 * the popup without a second round-trip.
 */
export const useActivateTierTrial = () => {
  const queryClient = useQueryClient();
  const userId = useSelectedUserId();
  return useMutation({
    mutationFn: async () => await withRefreshToken(() => activateTierTrial()),
    onSuccess: (data: RewardsUserData) => {
      if (userId) {
        useRewardsUpgradeStore
          .getState()
          .observe(userId, useRewardsUpgradeStore.getState().session, data);
      }
      queryClient.setQueryData([REWARDS, 'userData', userId], data);
      void queryClient.invalidateQueries({ queryKey: [REWARDS] });
    },
  });
};

/** How often the yield boost card re-reads a claim that is still being paid. */
const YIELD_BOOST_PENDING_POLL_MS = secondsToMilliseconds(10);

/**
 * The user's yield boost: their tier's rate, what they have earned, and what
 * is waiting to be claimed.
 *
 * It accrues once a day, so a minute of staleness is invisible. While a claim
 * is still being paid it polls, so the card settles on its own once the
 * transfer is mined.
 */
export const useYieldBoostSummary = () => {
  const userId = useSelectedUserId();
  return useQuery({
    queryKey: [REWARDS, 'yieldBoost', userId],
    queryFn: async () => await withRefreshToken(() => fetchYieldBoostSummary()),
    enabled: !!userId,
    staleTime: secondsToMilliseconds(60),
    gcTime: secondsToMilliseconds(300),
    refetchInterval: query =>
      query.state.data?.pendingClaim ? YIELD_BOOST_PENDING_POLL_MS : false,
  });
};

/**
 * Claim the user's accrued yield boost. The backend sends it in soFUSE, so
 * there is no passkey prompt: the request is the claim.
 *
 * The account is read when the claim is made rather than when the screen last
 * rendered, so a switch mid-claim can't file one account's result under the
 * other's key.
 */
export const useClaimYieldBoost = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const user = useUserStore.getState().users.find(candidate => candidate.selected);
      if (!user?.userId) throw new Error('Sign in again to claim your yield boost.');
      const result = await withRefreshToken(() => claimYieldBoost());
      return { ...result, userId: user.userId, safeAddress: user.safeAddress };
    },
    onSuccess: ({ summary, userId, safeAddress }) => {
      queryClient.setQueryData<YieldBoostSummary>([REWARDS, 'yieldBoost', userId], summary);
      // The payout lands in the soFUSE vault, so the savings figures move.
      refreshRewardsAfterSavings(queryClient, userId, safeAddress);
    },
  });
};
