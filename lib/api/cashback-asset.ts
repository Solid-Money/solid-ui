import { getJWTToken, getPlatformHeaders } from '@/lib/api';
import {
  isCashbackAssetClaimResult,
  isCashbackAssetHistoryPage,
  isCashbackAssetRewardsView,
  isCashbackAssetState,
} from '@/lib/cashbackAsset';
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

/** A 2xx body that is not the shape the screens read: the request failed. */
export class CashbackAssetResponseError extends Error {
  constructor(what: string) {
    super(`Unexpected ${what} response from the server`);
    this.name = 'CashbackAssetResponseError';
  }
}

/** The response's JSON, checked against what the screens read. */
const readChecked = async <T>(
  response: Response,
  check: (value: unknown) => value is T,
  what: string,
): Promise<T> => {
  const body: unknown = await response.json();
  if (!check(body)) throw new CashbackAssetResponseError(what);
  return body;
};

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
  return readChecked(response, isCashbackAssetState, 'cashback asset');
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
  return readChecked(response, isCashbackAssetState, 'cashback asset');
};

/** The Your rewards screen (T-506), or `available: false` without the picker. */
export const fetchCashbackAssetRewards = async (): Promise<CashbackAssetRewardsView> => {
  const response = await fetch(`${ENDPOINT}/rewards`, {
    headers: headers(),
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return readChecked(response, isCashbackAssetRewardsView, 'rewards');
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
  return readChecked(response, isCashbackAssetHistoryPage, 'rewards history');
};

/**
 * Claim every ready asset, or only `assets`, to the user's Solid account.
 * Throws the Response on a refusal: 400 below the minimum or with nothing to
 * claim, 403 while claims are off, 502 when nothing could be sent.
 */
/**
 * Claim every ready asset, or `assets`. With `expectedUsd`, the total the user
 * confirmed, the server refuses (409, `CASHBACK_ASSET_CLAIM_CHANGED`) rather
 * than claim more than that, when more turned ready since it was shown.
 */
export const claimCashbackAssetRewards = async (
  assets?: CashbackAssetKey[],
  expectedUsd?: number,
): Promise<CashbackAssetClaimResult> => {
  const response = await fetch(`${ENDPOINT}/rewards/claim`, {
    method: 'POST',
    headers: headers(),
    credentials: 'include',
    body: JSON.stringify({
      ...(assets ? { assets } : {}),
      ...(expectedUsd !== undefined ? { expectedUsd } : {}),
    }),
  });
  if (!response.ok) throw response;
  return readChecked(response, isCashbackAssetClaimResult, 'claim');
};
