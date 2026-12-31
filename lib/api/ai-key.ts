import { z } from 'zod';

import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';

import type { AiApiAdSource } from '@/lib/aiApiAttribution';

/**
 * Buying and keeping an AI API key without a Solid account.
 *
 * Sent without cookies or a session, whoever is signed in: what lets a request
 * in is the claim token, API key or emailed token it carries.
 */
const request = async <T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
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
  return response.status === 204 ? (undefined as T) : response.json();
};

export type AiKeyClaim =
  | { status: 'pending' }
  | { status: 'ready'; secret: string; balanceUsd: number };

/** The ways a balance can be topped up. A connected wallet and Solid balance are crypto. */
export interface AiKeyPayMethods {
  card: boolean;
  crypto: boolean;
  cashApp: boolean;
}

/** Extra credit, once, for a first top-up of `minimumUsd` or more. */
const firstTopUpBonus = z.object({ bonusUsd: z.number(), minimumUsd: z.number() });
export type AiFirstTopUpBonus = z.infer<typeof firstTopUpBonus>;

export const fetchAiKeyOffer = () =>
  request<{
    available: boolean;
    inviteOnly?: boolean;
    optionsUsd: number[];
    /** Absent from a backend that only takes cards. */
    methods?: AiKeyPayMethods;
    /** For new customers. Null while there is none; absent from an older backend. */
    firstTopUpBonus?: AiFirstTopUpBonus | null;
  }>('GET', '/offer');

/** Email a link that opens the account of this address, new or not. */
export const sendAiLoginLink = async (
  input: { email: string; marketingConsent?: boolean } & Partial<AiApiAdSource>,
) =>
  z
    .object({ resendInSeconds: z.number() })
    .parse(await request<unknown>('POST', '/login-link', { body: input }));

/** Open the account a link was sent for. `secret` is its key, the same one each time. */
export const openAiLoginLink = async (token: string) =>
  z
    .object({ secret: z.string().min(1), email: z.string(), isNew: z.boolean() })
    .parse(await request<unknown>('POST', '/login', { body: { token } }));

/** The address a link that has expired was sent to; null when `error` is something else. */
export const expiredAiLoginLink = async (
  error: unknown,
): Promise<{ email: string | null } | null> => {
  if (!(error instanceof Response) || error.status !== 410) return null;
  const body = await error
    .clone()
    .json()
    .catch(() => null);
  return { email: typeof body?.email === 'string' ? body.email : null };
};

/** Keys bought with the account's email before it had an account. */
export const fetchOlderAiKeys = async (apiKey: string) =>
  z
    .object({ keys: z.array(z.object({ last4: z.string(), balanceUsd: z.number() })) })
    .parse(await request<unknown>('GET', '/older-keys', { apiKey })).keys;

/** Put a key made before the account in it. That key is then the account's own. */
export const addExistingAiKey = (apiKey: string, key: string) =>
  request<{ added: true }>('POST', '/existing-key', { apiKey, body: { key } });

const overview = z.object({
  balanceUsd: z.number(),
  /** Below this the key is refused, free models included. */
  minimumUsd: z.number(),
  /** Everything ever bought: it only goes up, so a rise is a payment landing. */
  purchasedUsd: z.number(),
  /** What was given on top of that. Absent from an older backend. */
  bonusUsd: z.number().optional(),
  /** Still to be had by this account; null once it was, or when it can't be. */
  firstTopUpBonus: firstTopUpBonus.nullish(),
  /** Of the account, or given on Stripe before there was one; null before either. */
  email: z.string().nullable(),
  /** Opened with a link sent to `email`. Absent from a backend that can't send one. */
  loggedIn: z.boolean().optional(),
  paused: z.boolean(),
  key: z.object({
    last4: z.string(),
    createdAt: z.string(),
    lastUsedAt: z.string().nullable(),
    firstUsedAt: z.string().nullable(),
  }),
  month: z.object({
    key: z.string().regex(/^\d{4}-\d{2}$/),
    spentUsd: z.number(),
    requests: z.number(),
  }),
  daily: z.array(z.object({ day: z.string(), spentUsd: z.number() })),
  topModels: z.array(
    z.object({
      model: z.string(),
      name: z.string(),
      tokens: z.number(),
      requests: z.number(),
      spentUsd: z.number(),
    }),
  ),
});

export type AiKeyOverview = z.infer<typeof overview>;

export const fetchAiKeyOverview = async (apiKey: string): Promise<AiKeyOverview> =>
  overview.parse(await request<unknown>('GET', '/overview', { apiKey }));

const key = z.object({
  id: z.string(),
  name: z.string(),
  last4: z.string(),
  /** The one this browser holds. It manages the others and can't be deleted. */
  main: z.boolean(),
  /** Null: no limit of its own, only the balance. */
  monthlyLimitUsd: z.number().nullable(),
  spentThisMonthUsd: z.number(),
  totalSpentUsd: z.number(),
  status: z.string(),
  createdAt: z.string(),
});
const keyList = z.object({
  keys: z.array(key),
  maxKeys: z.number(),
  maxMonthlyLimitUsd: z.number(),
});
const paymentList = z.object({
  payments: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      amountUsd: z.number(),
      createdAt: z.string(),
      receiptId: z.string().nullable(),
      /** "10.00 USDC on Base", for one paid with crypto, and where to look it up. */
      description: z.string().nullish(),
      url: z.string().nullish(),
    }),
  ),
});

export type AiKeyRow = z.infer<typeof key>;
export type AiKeyPayment = z.infer<typeof paymentList>['payments'][number];
/** A null limit is no limit. */
export type AiKeyInput = { name: string; monthlyLimitUsd: number | null };

export const fetchAiKeys = async (apiKey: string) =>
  keyList.parse(await request<unknown>('GET', '/keys', { apiKey }));

/** The secret is in this answer only. */
export const createAiKey = async (apiKey: string, input: AiKeyInput) =>
  z
    .object({ key, secret: z.string() })
    .parse(await request<unknown>('POST', '/keys', { apiKey, body: input }));

export const updateAiKey = (apiKey: string, id: string, input: Partial<AiKeyInput>) =>
  request<unknown>('PATCH', `/keys/${encodeURIComponent(id)}`, { apiKey, body: input });

export const deleteAiKey = (apiKey: string, id: string) =>
  request<void>('DELETE', `/keys/${encodeURIComponent(id)}`, { apiKey });

export const fetchAiKeyPayments = async (apiKey: string) =>
  paymentList.parse(await request<unknown>('GET', '/payments', { apiKey })).payments;

export const fetchAiKeyReceipt = (apiKey: string, receiptId: string) =>
  request<{ url: string }>('GET', `/payments/${encodeURIComponent(receiptId)}/receipt`, {
    apiKey,
  });

const coins = z.object({
  coins: z.array(
    z.object({
      symbol: z.string(),
      networks: z.array(z.object({ chain: z.string(), name: z.string(), minimumUsd: z.number() })),
    }),
  ),
});
const cryptoAddress = z.object({
  address: z.string(),
  chain: z.string(),
  networkName: z.string(),
  symbol: z.string(),
  minimumUsd: z.number(),
  /** Of an EVM network, which a connected wallet can pay on. */
  chainId: z.number().nullable(),
  /** Null for the network's own coin. */
  tokenAddress: z.string().nullable(),
});
const deposits = z.object({
  deposits: z.array(
    z.object({
      id: z.string(),
      state: z.enum(['confirming', 'delayed', 'added', 'returned']),
      networkName: z.string(),
      symbol: z.string().nullable(),
      amount: z.string().nullable(),
      /** What it adds, once known: the network fee comes out of what was sent. */
      addedUsd: z.number().nullable(),
      /** What came on top of that, once it is added. */
      bonusUsd: z.number().optional(),
      createdAt: z.string(),
    }),
  ),
});

export type AiCryptoCoin = z.infer<typeof coins>['coins'][number];
export type AiCryptoNetwork = AiCryptoCoin['networks'][number];
export type AiCryptoAddress = z.infer<typeof cryptoAddress>;
export type AiCryptoDeposit = z.infer<typeof deposits>['deposits'][number];

export const fetchAiCryptoCoins = async () =>
  coins.parse(await request<unknown>('GET', '/crypto')).coins;

/** The account's own address on a network. The same one each time. */
export const fetchAiCryptoAddress = async (
  apiKey: string,
  input: { chain: string; symbol: string },
) =>
  cryptoAddress.parse(await request<unknown>('POST', '/crypto/address', { apiKey, body: input }));

/** Payments seen on the account's addresses since `sinceMs`, newest first. */
export const fetchAiCryptoDeposits = async (apiKey: string, sinceMs: number) =>
  deposits.parse(await request<unknown>('GET', `/crypto/deposits?since=${sinceMs}`, { apiKey }))
    .deposits;

export const payAiKeyWithCashApp = async (
  apiKey: string,
  input: { amountUsd: number; countryCode: string },
) =>
  z
    .object({
      invoice: z.string(),
      cashAppUrl: z.string().nullable(),
      expiresAt: z.string().nullish(),
    })
    .parse(await request<unknown>('POST', '/cash-app', { apiKey, body: input }));

/** The page Stripe and an emailed link come back to. The backend knows these by name. */
export type AiKeyPage = 'ai-api-2' | 'ai-api-3';

export const buyAiKey = (input: { email: string; amountUsd: number } & Partial<AiApiAdSource>) =>
  request<{ url: string; sessionId: string; claimToken: string }>('POST', '/checkout', {
    body: input,
  });

export const addAiKeyCredits = (apiKey: string, amountUsd: number, page?: AiKeyPage) =>
  request<{ url: string }>('POST', '/checkout', { apiKey, body: { amountUsd, page } });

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

export const sendAiKeyLink = (email: string, page?: AiKeyPage) =>
  request<{ sent: true }>('POST', '/key-link', { body: { email, page } });

export const replaceAiKey = (token: string) =>
  request<{ secret: string; balanceUsd: number }>('POST', '/replace-key', { body: { token } });

/** What an agent's key may spend, and whether the balance lets it work at all. */
const agentBudget = {
  budgetPresetsUsd: z.array(z.number()),
  defaultBudgetUsd: z.number(),
  maxMonthlyLimitUsd: z.number(),
  balanceUsd: z.number(),
  /** Below this every request is refused, free models included. */
  minimumUsd: z.number(),
  /** Offer credits before approving while the balance is short. Absent from an older backend. */
  topUpFirst: z.boolean().optional(),
};
const agentSignIn = z.object({
  userCode: z.string(),
  agent: z.string(),
  agentLabel: z.string(),
  status: z.enum(['pending', 'approved', 'denied', 'expired', 'claimed']),
  expiresAt: z.string(),
  ...agentBudget,
});
const connector = z.object({
  clientName: z.string(),
  /** Null for a client that is neither. */
  app: z.enum(['ChatGPT', 'Claude']).nullable().catch(null),
  redirectHost: z.string(),
  ...agentBudget,
});

export type AiAgentSignIn = z.infer<typeof agentSignIn>;
export type AiConnectorRequest = z.infer<typeof connector>;
/** An OAuth authorization request, as its query string had it. */
export type AiConnectorQuery = Record<string, string>;

/**
 * A coding agent asking for a key of the account's own: what it is, and the
 * limits it could be given. 404 is no such code; 401 a key that no longer works.
 */
export const fetchAiAgentSignIn = async (apiKey: string, userCode: string) =>
  agentSignIn.parse(
    await request<unknown>('GET', `/agent/sign-ins/${encodeURIComponent(userCode)}`, { apiKey }),
  );

/** A null limit is no limit. The agent then collects its key by itself. */
export const approveAiAgentSignIn = async (
  apiKey: string,
  userCode: string,
  monthlyLimitUsd: number | null,
) =>
  z.object({ status: z.literal('approved'), agentLabel: z.string() }).parse(
    await request<unknown>('POST', `/agent/sign-ins/${encodeURIComponent(userCode)}/approve`, {
      apiKey,
      body: { monthlyLimitUsd },
    }),
  );

export const denyAiAgentSignIn = async (apiKey: string, userCode: string) =>
  z.object({ status: z.literal('denied') }).parse(
    await request<unknown>('POST', `/agent/sign-ins/${encodeURIComponent(userCode)}/deny`, {
      apiKey,
    }),
  );

/** Who a ChatGPT or Claude connector is for. 400, with a message, is a request that can't be. */
export const describeAiConnector = async (apiKey: string, query: AiConnectorQuery) =>
  connector.parse(
    await request<unknown>('POST', '/connector/describe', { apiKey, body: { request: query } }),
  );

/** Where to send the browser now, whichever way it went. */
export const decideAiConnector = async (
  apiKey: string,
  input: { request: AiConnectorQuery; allow: boolean; monthlyLimitUsd?: number | null },
) =>
  z
    .object({ redirectTo: z.string().min(1) })
    .parse(await request<unknown>('POST', '/connector/decide', { apiKey, body: input }));

/** The answer's status, when it was the backend that refused. */
export const aiKeyRefusal = (error: unknown): number | null =>
  error instanceof Response ? error.status : null;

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
  if (error.status === 500) return fallback;
  const body = await error
    .clone()
    .json()
    .catch(() => null);
  const message = typeof body?.message === 'string' ? body.message : null;
  // The rate limiter names itself; anything else that says to wait says it better.
  if (error.status === 429 && (!message || message.startsWith('ThrottlerException'))) {
    return 'Too many tries. Wait a minute, then try again.';
  }
  return message ?? fallback;
};
