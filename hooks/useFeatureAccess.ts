import { useQuery } from '@tanstack/react-query';

import useUser from '@/hooks/useUser';
import { getFeatureAccess } from '@/lib/api';
import { WhitelistedFeature } from '@/lib/types';
import { useUserStore } from '@/store/useUserStore';

export const FEATURE_ACCESS_QUERY_KEY = 'featureAccess';

/** How long the answer is trusted before it is asked again. */
const STALE_MS = 5 * 60 * 1000;

/**
 * Whether this user has a feature that is still held back from the public —
 * Onramper's "Credit card" deposit, cash-out, or the redesigned swap.
 *
 * ## Why the server owns this
 *
 * One whitelist on the server (`FEATURE_WHITELIST_USERNAMES`) grants all of
 * them; a feature may also have its own list (Scan to Pay:
 * `QR_PAY_WHITELIST_USERNAMES`) that grants it alone. qa opens them to
 * everyone (`FEATURE_WHITELIST_ENFORCED=false`). A
 * build flag could express neither, and the routes behind these features refuse
 * non-whitelisted users anyway, so the app only mirrors that answer. The swap
 * is the exception: both forms use the same routes, so it only picks the form.
 *
 * Cash App is not read from here: it is also open to every US user, which only
 * `/orchestra/config` combines — see useIsCashAppAvailable.
 *
 * ## Fails closed
 *
 * `false` until the request answers, and `false` if it fails, so a feature
 * never flashes on for a user who does not have it. One request serves every
 * feature: the query is shared, and cached for five minutes because the list
 * changes with a deploy, not per render.
 */
export const useHasFeature = (feature: Exclude<WhitelistedFeature, 'cashApp'>): boolean =>
  useFeatureAccess(feature).hasFeature;

const useFeatureAccessQuery = () => {
  const { user } = useUser();
  const pendingAuthUserId = useUserStore(state => state.pendingAuthUserId);
  // The welcome screen selects the incoming account before its passkey replaces
  // the session. Do not cache the outgoing session's grant under that account.
  const accountId = pendingAuthUserId ? undefined : user?.userId;
  const { data, isError, refetch } = useQuery({
    queryKey: [FEATURE_ACCESS_QUERY_KEY, accountId],
    queryFn: getFeatureAccess,
    enabled: !!accountId,
    staleTime: STALE_MS,
    retry: 1,
  });

  return {
    accountId,
    data,
    isError,
    ready: !pendingAuthUserId && (data !== undefined || isError || !accountId),
    refetch,
  };
};

/**
 * The same answer, plus whether it is known yet: `ready` is false while the
 * request is out, and `isError` means it failed with nothing cached.
 */
export const useFeatureAccess = (
  feature: Exclude<WhitelistedFeature, 'cashApp'>,
): { hasFeature: boolean; ready: boolean; isError: boolean; retry: () => void } => {
  const { accountId, data, isError, ready, refetch } = useFeatureAccessQuery();

  return {
    hasFeature: !!accountId && data?.features?.[feature] === true,
    ready,
    isError: isError && data === undefined,
    retry: () => void refetch(),
  };
};

/** The UI pilot uses the existing production Onramper cohort. */
export const useUiRefreshAccess = (): { hasFeature: boolean; ready: boolean } => {
  const { accountId, data, isError, ready } = useFeatureAccessQuery();

  return {
    hasFeature: !!accountId && !isError && data?.features?.onramper === true,
    ready,
  };
};

export const useUiRefresh = (): boolean => useUiRefreshAccess().hasFeature;

export default useHasFeature;
