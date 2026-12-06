import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';
import { chooseCashbackAsset, fetchCashbackAsset } from '@/lib/api/cashback-asset';
import { readCashbackAssetError } from '@/lib/cashbackAsset';
import { withRefreshToken } from '@/lib/utils';
import { useUserStore } from '@/store/useUserStore';

import type { CashbackAssetKey, CashbackAssetState } from '@/lib/types/cashback-asset';

export const cashbackAssetQueryKey = (userId?: string) => ['cashback-asset', userId] as const;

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
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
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
 * Move the user to an asset, for rewards earned from now on. On success the
 * picker's state is replaced with the server's answer (the new current asset
 * and what is left of the month's changes).
 */
export const useChooseCashbackAsset = () => {
  const queryClient = useQueryClient();
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  return useMutation({
    mutationFn: ({ asset }: { asset: CashbackAssetKey; from: CashbackAssetKey }) =>
      withRefreshToken(() => chooseCashbackAsset(asset)),
    onSuccess: (next, { asset, from }) => {
      queryClient.setQueryData(cashbackAssetQueryKey(userId), next);
      track(TRACKING_EVENTS.CASHBACK_ASSET_CHANGE_COMPLETED, { asset, from });
    },
    onError: async (error, { asset, from }) => {
      const reason = await readCashbackAssetError(error);
      track(TRACKING_EVENTS.CASHBACK_ASSET_CHANGE_FAILED, {
        asset,
        from,
        status: reason.status,
        code: reason.code,
      });
      // A refusal means what the screen shows is out of date (the month's
      // change was used elsewhere, an asset was switched off): read it again.
      if (reason.status !== null) {
        void queryClient.invalidateQueries({ queryKey: cashbackAssetQueryKey(userId) });
      }
    },
  });
};
