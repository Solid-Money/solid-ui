import { getJWTToken, getPlatformHeaders } from '@/lib/api';
import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';

import type {
  BusinessPreorder,
  BusinessPreorderOffer,
  MyBusinessPreorder,
  SaveBusinessPreorderDetails,
} from '@/lib/types/business-preorder';

const ENDPOINT = `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/business-preorders`;

/*
 * The screens render these bodies directly, so each is checked for the fields
 * they read before it is returned. A body of the wrong shape is thrown as an
 * error, which the query shows as a failed load instead of a crash.
 */
const PREORDER_STATUSES = new Set(['paid', 'details_submitted', 'refunded']);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isOffer = (value: unknown): value is BusinessPreorderOffer =>
  isObject(value) &&
  typeof value.enabled === 'boolean' &&
  typeof value.priceUsd === 'number' &&
  typeof value.regularPriceUsd === 'number' &&
  typeof value.discountPercent === 'number' &&
  typeof value.launchLabel === 'string' &&
  typeof value.refundDeadline === 'string';

const isPreorder = (value: unknown): value is BusinessPreorder =>
  isObject(value) &&
  typeof value.status === 'string' &&
  PREORDER_STATUSES.has(value.status) &&
  typeof value.paidUsd === 'string' &&
  isObject(value.company);

const isMyOffer = (value: unknown): value is MyBusinessPreorder['offer'] =>
  isOffer(value) && typeof (value as unknown as Record<string, unknown>).available === 'boolean';

const isMyPreorder = (value: unknown): value is MyBusinessPreorder =>
  isObject(value) &&
  isMyOffer(value.offer) &&
  Array.isArray(value.monthlyVolumeOptions) &&
  value.monthlyVolumeOptions.every(option => typeof option === 'string') &&
  (value.preorder === null || isPreorder(value.preorder));

const readBody = async <T>(
  response: Response,
  isValid: (value: unknown) => value is T,
  what: string,
): Promise<T> => {
  const body: unknown = await response.json();
  if (!isValid(body)) throw new Error(`Unexpected ${what} response from the server`);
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

/** The price and launch, for the page people see before they sign in. */
export const fetchBusinessPreorderOffer = async (): Promise<BusinessPreorderOffer> => {
  const response = await fetch(`${ENDPOINT}/offer`, { credentials: 'omit' });
  if (!response.ok) throw response;
  return readBody(response, isOffer, 'offer');
};

/** The offer as it applies to this user, and their pre-order if they have one. */
export const fetchMyBusinessPreorder = async (): Promise<MyBusinessPreorder> => {
  const response = await fetch(`${ENDPOINT}/me`, {
    headers: headers(),
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return readBody(response, isMyPreorder, 'pre-order');
};

/**
 * Save the company details: a draft, or sent with `submit: true`. Throws the
 * Response on a refusal: 400 with the fields to fix, 404 before paying, 409
 * once refunded.
 */
export const saveBusinessPreorderDetails = async (
  details: SaveBusinessPreorderDetails,
): Promise<BusinessPreorder> => {
  const response = await fetch(`${ENDPOINT}/me/details`, {
    method: 'PUT',
    headers: headers(),
    credentials: 'include',
    body: JSON.stringify(details),
  });
  if (!response.ok) throw response;
  return readBody(response, isPreorder, 'pre-order');
};
