import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';

import type { AiApiAdSource } from '@/lib/aiApiAttribution';

/**
 * Buying and keeping an AI API key without a Solid account.
 *
 * Sent without cookies or a session, whoever is signed in: what lets a request
 * in is the claim token, API key or emailed token it carries.
 */
const request = async <T>(
  method: 'GET' | 'POST',
  path: string,
  { body, apiKey }: { body?: unknown; apiKey?: string } = {},
): Promise<T> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/ai-api/guest${path}`,
    {
      method,
      credentials: 'omit',
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

export type AiKeyClaim =
  | { status: 'pending' }
  | { status: 'ready'; secret: string; balanceUsd: number };

export const fetchAiKeyOffer = () =>
  request<{ available: boolean; inviteOnly?: boolean; optionsUsd: number[] }>('GET', '/offer');

export const buyAiKey = (input: { email: string; amountUsd: number } & Partial<AiApiAdSource>) =>
  request<{ url: string; sessionId: string; claimToken: string }>('POST', '/checkout', {
    body: input,
  });

export const addAiKeyCredits = (apiKey: string, amountUsd: number) =>
  request<{ url: string }>('POST', '/checkout', { apiKey, body: { amountUsd } });

export const claimAiKey = async (input: { sessionId: string; claimToken: string }) => {
  const claim = await request<AiKeyClaim>('POST', '/claim', { body: input });
  // Anything else would leave the buyer waiting on a page with no way out.
  if (claim?.status !== 'pending' && claim?.status !== 'ready') {
    throw new Error('Unexpected claim response');
  }
  return claim;
};

export const fetchAiKeyBalance = (apiKey: string) =>
  request<{ balanceUsd: number }>('GET', '/balance', { apiKey });

export const sendAiKeyLink = (email: string) =>
  request<{ sent: true }>('POST', '/key-link', { body: { email } });

export const replaceAiKey = (token: string) =>
  request<{ secret: string; balanceUsd: number }>('POST', '/replace-key', { body: { token } });

/** A problem found in the browser, worded for the user. */
export class AiKeyProblem extends Error {}

/** Whether the same request could still work: it never arrived, or the backend was busy. */
export const canRetryAiKey = (error: unknown): boolean =>
  !(error instanceof Response) || error.status === 429 || error.status >= 500;

/** What went wrong, when it is written for the user. */
export const aiKeyErrorMessage = async (error: unknown): Promise<string> => {
  const fallback = 'Something went wrong. Please try again.';
  if (error instanceof AiKeyProblem) return error.message;
  if (!(error instanceof Response)) return fallback;
  if (error.status === 429) return 'Too many tries. Wait a minute, then try again.';
  if (error.status === 500) return fallback;
  const body = await error
    .clone()
    .json()
    .catch(() => null);
  return typeof body?.message === 'string' ? body.message : fallback;
};
