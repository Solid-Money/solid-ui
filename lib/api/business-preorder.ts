import { getJWTToken, getPlatformHeaders } from '@/lib/api';
import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';

import type {
  BusinessPreorder,
  BusinessPreorderOffer,
  MyBusinessPreorder,
  SaveBusinessPreorderDetails,
} from '@/lib/types/business-preorder';

const ENDPOINT = `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/business-preorders`;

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
  return response.json();
};

/** The offer as it applies to this user, and their pre-order if they have one. */
export const fetchMyBusinessPreorder = async (): Promise<MyBusinessPreorder> => {
  const response = await fetch(`${ENDPOINT}/me`, {
    headers: headers(),
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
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
  return response.json();
};
