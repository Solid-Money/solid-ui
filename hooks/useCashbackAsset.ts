import { useCallback } from 'react';
import { type Href } from 'expo-router';
import {
  type MutateOptions,
  useInfiniteQuery,
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';
import {
  chooseCashbackAsset,
  claimCashbackAssetRewards,
  fetchCashbackAsset,
  fetchCashbackAssetHistory,
  fetchCashbackAssetRewards,
} from '@/lib/api/cashback-asset';
import { readCashbackAssetError, readCashbackClaimError } from '@/lib/cashbackAsset';
import {
  isLocalRewardsPreview,
  LOCAL_CASHBACK_REWARDS,
  LOCAL_CASHBACK_REWARDS_HISTORY,
} from '@/lib/localRewardsPreview';
import { withRefreshToken } from '@/lib/utils';
import { useUserStore } from '@/store/useUserStore';

import type {
  CashbackAssetHistoryFilter,
  CashbackAssetKey,
  CashbackAssetPickerSource,
  CashbackAssetRewardsView,
  CashbackAssetState,
} from '@/lib/types/cashback-asset';

export const cashbackAssetQueryKey = (userId?: string) => ['cashback-asset', userId] as const;
export const cashbackRewardsQueryKey = (userId?: string) =>
  ['cashback-asset', userId, 'rewards'] as const;
const historyQueryKey = (userId: string | undefined, source: CashbackAssetHistoryFilter) =>
  ['cashback-asset', userId, 'history', source] as const;
const localRewardsKey = ['local-rewards-preview'] as const;

/** The history's page size: a screenful and a little more. */
const HISTORY_PAGE = 30;

const useSelectedUserId = () =>
  useUserStore(state => state.users.find(user => user.selected)?.userId);

/** The account selected right now, read outside React. */
const selectedUserIdNow = () => useUserStore.getState().users.find(user => user.selected)?.userId;

/** The user switched accounts while a change or claim was being sent. */
export class CashbackAssetAccountChangedError extends Error {
  constructor() {
    super('The account changed before the request was sent');
    this.name = 'CashbackAssetAccountChangedError';
  }
}

/**
 * `request`, sent only while `account`, the one selected when the user
 * submitted, is still the selected one. Request headers carry the selected
 * account's token at the moment each attempt goes out, so a retry after a
 * token refresh must not pair this account's change or claim with another
 * account's credentials.
 */
const sendForAccount = <T>(account: string | undefined, request: () => Promise<T>): Promise<T> =>
  withRefreshToken(() =>
    account && selectedUserIdNow() === account
      ? request()
      : Promise.reject(new CashbackAssetAccountChangedError()),
  );

/** A mutation's variables, with the account selected when it was submitted. */
type ForAccount<T> = T & { account: string | undefined };

/**
 * `mutation`, with the selected account bound into its variables when the
 * user submits. A mutation started offline is paused after `onMutate` and its
 * request sent once the app is back online: read then, the account could be
 * one the user switched to meanwhile. Bound here, the request guard and every
 * cache update afterwards name the account the user submitted for.
 */
const bindAccount = <TData, TVariables, TContext>(
  mutation: UseMutationResult<TData, Error, ForAccount<TVariables>, TContext>,
) => ({
  ...mutation,
  mutate: (
    variables: TVariables,
    options?: MutateOptions<TData, Error, ForAccount<TVariables>, TContext>,
  ) => mutation.mutate({ ...variables, account: selectedUserIdNow() }, options),
  mutateAsync: (
    variables: TVariables,
    options?: MutateOptions<TData, Error, ForAccount<TVariables>, TContext>,
  ) => mutation.mutateAsync({ ...variables, account: selectedUserIdNow() }, options),
});

/**
 * The cashback asset picker (T-505): which assets the user may take their
 * cashback and referral rewards in, their current one, the month's change
 * allowance and every line of text, all from the server.
 *
 * Staged to internal team members tagged `cashback_asset` until an admin opens
 * it to everyone. Fails closed: `available` is false until the request
 * answers, and while the latest request has failed, so the entry row only
 * shows for a user the server says has the picker.
 */
export const useCashbackAsset = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const userId = useSelectedUserId();
  const query = useQuery<CashbackAssetState>({
    queryKey: cashbackAssetQueryKey(userId),
    queryFn: () => withRefreshToken(() => fetchCashbackAsset()),
    enabled: enabled && !!userId,
    staleTime: 60 * 1000,
    retry: 1,
  });
  const state = query.isError ? undefined : query.data;
  return {
    ...query,
    state: state?.available ? state : undefined,
    available: state?.available === true,
  };
};

/**
 * Card onboarding's one-time cashback asset step (T-506). Given where the
 * flow would go once the card is created, it returns the picker first for a
 * user who has it and has never picked, carrying where to go after it;
 * everyone else goes straight on. While the picker's state is still loading,
 * or could not be read, the step is skipped rather than holding up the card.
 *
 * The state is read from the cache when the card is created, not when the
 * button was pressed: a picker read that lands while the card is being made
 * still counts.
 */
export const useCardOnboardingCashbackStep = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const queryClient = useQueryClient();
  const userId = useSelectedUserId();
  // Keeps the picker's read running so it is in the cache by then.
  useCashbackAsset({ enabled });
  return useCallback(
    (next: 'card' | 'activate', fallback: Href): Href => {
      if (!enabled) return fallback;
      const read = queryClient.getQueryState<CashbackAssetState>(cashbackAssetQueryKey(userId));
      const state = read?.status === 'success' ? read.data : undefined;
      return state?.available && state.current.chosenAt === null
        ? ({ pathname: path.CARD_CASHBACK_ASSET as string, params: { next } } as Href)
        : fallback;
    },
    [enabled, queryClient, userId],
  );
};

/**
 * Move the user to an asset, for rewards earned from now on. On success the
 * picker's state is replaced with the server's answer (the new current asset
 * and what is left of the month's changes).
 */
export const useChooseCashbackAsset = () => {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({
      asset,
      account,
    }: ForAccount<{
      asset: CashbackAssetKey;
      from: CashbackAssetKey;
      /** The user had never picked: this is their first pick. */
      firstPick: boolean;
      source: CashbackAssetPickerSource;
    }>) => sendForAccount(account, () => chooseCashbackAsset(asset)),
    // `account` is the one the change was submitted for, whichever is
    // selected by the time it answers.
    onSuccess: async (next, { asset, from, firstPick, source, account }) => {
      const key = cashbackAssetQueryKey(account);
      // A picker read that started before the change must not land after it.
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      queryClient.setQueryData(key, next);
      // The rewards screen names the current asset and its share.
      void queryClient.invalidateQueries({ queryKey: cashbackRewardsQueryKey(account) });
      track(
        firstPick
          ? TRACKING_EVENTS.CASHBACK_ASSET_PICKED
          : TRACKING_EVENTS.CASHBACK_ASSET_CHANGE_COMPLETED,
        { asset, from, source },
      );
    },
    onError: async (error, { asset, from, source, account }) => {
      const reason = await readCashbackAssetError(error);
      track(TRACKING_EVENTS.CASHBACK_ASSET_CHANGE_FAILED, {
        asset,
        from,
        source,
        status: reason.status,
        code: reason.code,
      });
      // Read the picker again: a refusal means what it shows is out of date
      // (the month's change was used elsewhere, an asset was switched off),
      // and a lost or unreadable answer may hide a change that was saved.
      // Only an account switch before sending proves nothing was sent.
      if (!(error instanceof CashbackAssetAccountChangedError)) {
        void queryClient.invalidateQueries({ queryKey: cashbackAssetQueryKey(account) });
      }
    },
  });
  return bindAccount(mutation);
};

/**
 * Your rewards (T-506): what is ready to claim per asset, what is pending and
 * why, the claim settings and every line of text. Fails closed like the
 * picker: `rewards` is undefined until the server says the user has it. A
 * refresh that fails afterwards (the one after a claim, say) keeps the last
 * answer, so the screen and its sheets stay up rather than sending the user
 * back to Rewards.
 */
export const useCashbackAssetRewards = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const userId = useSelectedUserId();
  const query = useQuery<CashbackAssetRewardsView>({
    queryKey: isLocalRewardsPreview ? localRewardsKey : cashbackRewardsQueryKey(userId),
    queryFn: () =>
      isLocalRewardsPreview
        ? Promise.resolve(LOCAL_CASHBACK_REWARDS)
        : withRefreshToken(fetchCashbackAssetRewards),
    enabled: enabled && (isLocalRewardsPreview || !!userId),
    staleTime: 30 * 1000,
    retry: 1,
  });
  const view = query.data;
  return {
    ...query,
    rewards: view?.available ? view : undefined,
  };
};

/** The rewards history, newest first, one page at a time. */
export const useCashbackAssetHistory = (source: CashbackAssetHistoryFilter) => {
  const userId = useSelectedUserId();
  return useInfiniteQuery({
    queryKey: isLocalRewardsPreview
      ? [...localRewardsKey, 'history', source]
      : historyQueryKey(userId, source),
    queryFn: async ({ pageParam }) => {
      if (isLocalRewardsPreview) {
        return {
          entries: LOCAL_CASHBACK_REWARDS_HISTORY.filter(
            row => source === 'all' || row.source === source,
          ),
          nextCursor: null,
        };
      }
      return withRefreshToken(() =>
        fetchCashbackAssetHistory({ source, before: pageParam, limit: HISTORY_PAGE }),
      );
    },
    initialPageParam: null as string | null,
    getNextPageParam: page => page.nextCursor,
    enabled: isLocalRewardsPreview || !!userId,
    staleTime: 30 * 1000,
  });
};

/**
 * Claim every ready asset, or one. Whatever happens, the rewards and history
 * are read again: a claim moves rows even when part of it fails.
 */
export const useClaimCashbackAssetRewards = () => {
  const queryClient = useQueryClient();
  // The account the claim was for, not whichever is selected when it ends.
  const refresh = (claimedFor: string | undefined) =>
    queryClient.invalidateQueries({
      predicate: query =>
        query.queryKey[0] === 'cashback-asset' &&
        query.queryKey[1] === claimedFor &&
        (query.queryKey[2] === 'rewards' || query.queryKey[2] === 'history'),
    });
  const mutation = useMutation({
    // `usd`, the total the user confirmed, caps the claim on the server: if
    // more turned ready since, nothing is claimed and the error says so.
    mutationFn: ({
      assets,
      usd,
      account,
    }: ForAccount<{
      assets: CashbackAssetKey[] | undefined;
      scope: 'all' | 'asset';
      usd: number;
    }>) => sendForAccount(account, () => claimCashbackAssetRewards(assets, usd)),
    onMutate: ({ assets, scope, usd }) => {
      track(TRACKING_EVENTS.CASHBACK_ASSET_CLAIM_STARTED, { scope, assets, usd });
    },
    onSuccess: (result, { scope }) => {
      track(TRACKING_EVENTS.CASHBACK_ASSET_CLAIM_COMPLETED, {
        scope,
        claim_id: result.claimId,
        claimed_usd: result.claimedUsd,
        processing_usd: result.processingUsd,
        failed_usd: result.failedUsd,
        assets: result.results.map(entry => `${entry.asset}:${entry.status}`),
      });
    },
    onError: async (error, { scope, usd }) => {
      const reason = await readCashbackClaimError(error);
      track(TRACKING_EVENTS.CASHBACK_ASSET_CLAIM_FAILED, {
        scope,
        usd,
        status: reason.status,
        code: reason.code,
      });
    },
    onSettled: (_result, _error, { account }) => {
      void refresh(account);
    },
  });
  return bindAccount(mutation);
};
