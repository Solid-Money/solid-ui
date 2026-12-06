import { getJWTToken, getPlatformHeaders } from '@/lib/api';
import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';

import type {
  CashbackAssetClaimResult,
  CashbackAssetHistoryFilter,
  CashbackAssetHistoryPage,
  CashbackAssetKey,
  CashbackAssetRewardsView,
  CashbackAssetState,
} from '@/lib/types/cashback-asset';

const ENDPOINT = `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cashback-asset`;

const headers = () => {
  const jwt = getJWTToken();
  return {
    'Content-Type': 'application/json',
    ...getPlatformHeaders(),
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
  };
};

/** The picker, or `available: false` for a user without it. */
export const fetchCashbackAsset = async (): Promise<CashbackAssetState> => {
  const response = await fetch(ENDPOINT, { headers: headers(), credentials: 'include' });
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Move the user's cashback to `asset`, for rewards earned from now on. Throws
 * the Response on a refusal: 429 once the month's changes are used (with
 * `resetsAt`), 400 for an asset not offered, 403 without the picker.
 */
export const chooseCashbackAsset = async (asset: CashbackAssetKey): Promise<CashbackAssetState> => {
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: headers(),
    credentials: 'include',
    body: JSON.stringify({ asset }),
  });
  if (!response.ok) throw response;
  return response.json();
};

/** The Your rewards screen (T-506), or `available: false` without the picker. */
export const fetchCashbackAssetRewards = async (): Promise<CashbackAssetRewardsView> => {
  const response = await fetch(`${ENDPOINT}/rewards`, {
    headers: headers(),
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

/** One page of the rewards history, newest first. */
export const fetchCashbackAssetHistory = async ({
  source,
  before,
  limit,
}: {
  source: CashbackAssetHistoryFilter;
  before?: string | null;
  limit?: number;
}): Promise<CashbackAssetHistoryPage> => {
  const params = new URLSearchParams({ source });
  if (before) params.set('before', before);
  if (limit) params.set('limit', String(limit));
  const response = await fetch(`${ENDPOINT}/rewards/history?${params.toString()}`, {
    headers: headers(),
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Claim every ready asset, or only `assets`, to the user's Solid account.
 * Throws the Response on a refusal: 400 below the minimum or with nothing to
 * claim, 403 while claims are off, 502 when nothing could be sent.
 */
export const claimCashbackAssetRewards = async (
  assets?: CashbackAssetKey[],
): Promise<CashbackAssetClaimResult> => {
  const response = await fetch(`${ENDPOINT}/rewards/claim`, {
    method: 'POST',
    headers: headers(),
    credentials: 'include',
    body: JSON.stringify(assets ? { assets } : {}),
  });
  if (!response.ok) throw response;
  return response.json();
};
