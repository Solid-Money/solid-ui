import { getJWTToken, getPlatformHeaders } from '@/lib/api';
import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';

import type { CashbackAssetKey, CashbackAssetState } from '@/lib/types/cashback-asset';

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
