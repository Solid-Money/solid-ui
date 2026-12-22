import { getJWTToken, getPlatformHeaders, toApiError } from '@/lib/api';
import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';

import type { GiftClaimResult, GiftConfig, PublicGift, SentGift, SentGifts } from './types';

const request = async <T>(path: string, failure: string, body?: object): Promise<T> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/gift-packets${path}`,
    {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      ...(body && { body: JSON.stringify(body) }),
    },
  );
  if (!response.ok) throw await toApiError(response, failure);
  return response.json();
};

/** Whether gifts are on, what can be sent, and how much is left today. */
export const fetchGiftConfig = () =>
  request<GiftConfig>('/config', 'Gifts are not available right now.');

export const fetchSentGifts = () => request<SentGifts>('', "Couldn't load your gifts.");

/**
 * What a link holds, for whoever holds the link. `key` is the public half of
 * its secret; the backend answers 404 without the right one. Public.
 */
export const fetchPublicGift = (index: number, key: string) =>
  request<PublicGift>(
    `/public/${index}?key=${encodeURIComponent(key)}`,
    "We couldn't open this gift.",
  );

/** Tell the backend about a gift once its deposit is on chain. 409 until it can see it. */
export const registerGift = (body: {
  depositTxHash: string;
  depositIndex: number;
  theme: string;
  message?: string;
}) => request<SentGift>('', "Couldn't save your gift.", body);

/** Tell the backend this user opened a gift: records it, and credits the bonus. */
export const reportGiftClaim = (body: { depositIndex: number; claimTxHash: string }) =>
  request<GiftClaimResult>('/claim', "Couldn't record your gift.", body);

export const reportGiftTakenBack = (index: number, reclaimTxHash: string) =>
  request<SentGift>(`/${index}/reclaim`, "Couldn't update your gift.", { reclaimTxHash });
