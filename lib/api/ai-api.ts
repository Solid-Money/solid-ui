import { z } from 'zod';

import { getJWTToken, getPlatformHeaders } from '@/lib/api';
import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';
import { AI_API_MODEL_CAPABILITIES } from '@/lib/types/ai-api';

import type { AiApiAdSource } from '@/lib/aiApiAttribution';
import type {
  AiApiBilling,
  AiApiFirstRequest,
  AiApiKey,
  AiApiModelCapability,
  AiApiOverview,
  AiApiPaymentMethod,
  AiApiPublicPricing,
  CreateAiApiKeyResponse,
} from '@/lib/types/ai-api';

const endpoint = (path: string) => `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/ai-api${path}`;

const headers = () => {
  const jwt = getJWTToken();
  return {
    'Content-Type': 'application/json',
    ...getPlatformHeaders(),
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
  };
};

const request = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const response = await fetch(endpoint(path), {
    method,
    headers: headers(),
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw response;
  if (response.status === 204) return undefined as T;
  return response.json();
};

const amount = z.number().nonnegative();
const modelCapability = z.enum(AI_API_MODEL_CAPABILITIES);
const unitPrice = z.object({
  unit: z.enum(['video_generations', 'video_seconds', 'output_images', 'input_characters']),
  priceUsd: amount,
  match: z.record(z.string(), z.string()).optional(),
});
const publicPricing = z.object({
  available: z.boolean(),
  baseUrl: z.string().nullable(),
  cashbackTiers: z.array(
    z.object({ tier: z.string(), rate: amount.max(1), monthlyCapUsd: amount }),
  ),
  cashbackSettlementDays: amount,
  walletMinimumUsd: amount.optional(),
  freeRequestsPerDay: amount.optional(),
  maxConcurrentRequestsPerKey: amount.optional(),
  models: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      provider: z.string().nullable(),
      logoUrl: z.string().nullable(),
      inputUsdPerMTok: amount,
      outputUsdPerMTok: amount,
      cachedInputUsdPerMTok: amount.nullish(),
      openRouterInputUsdPerMTok: amount.optional(),
      openRouterOutputUsdPerMTok: amount.optional(),
      openRouterMinPromptTokens: amount.int().positive().optional().catch(undefined),
      veniceInputUsdPerMTok: amount.optional(),
      veniceOutputUsdPerMTok: amount.optional(),
      veniceUnitPrice: unitPrice.optional().catch(undefined),
      officialInputUsdPerMTok: amount.nullable(),
      officialOutputUsdPerMTok: amount.nullable(),
      networkPricing: z.boolean().optional(),
      sellerName: z.string().optional(),
      serviceKind: z.enum(['video', 'image', 'audio', 'decision']).optional().catch(undefined),
      unitPrices: z.array(unitPrice).optional().catch(undefined),
      capabilities: z
        .array(z.unknown())
        .transform(tags =>
          tags.filter((tag): tag is AiApiModelCapability => modelCapability.safeParse(tag).success),
        )
        .optional()
        .catch(undefined),
      free: z.boolean().optional(),
      tokensPerSecond: amount.nullish(),
      timeToFirstTokenMs: amount.nullish(),
    }),
  ),
});

/** Cacheable catalog, deliberately sent without an account, cookies or JWT. */
export const fetchAiApiPricing = async (): Promise<AiApiPublicPricing> => {
  const response = await fetch(endpoint('/public/pricing?video=1&media=1'), {
    credentials: 'omit',
  });
  if (!response.ok) throw response;
  return publicPricing.parse(await response.json());
};

export const fetchAiApiFirstRequest = (id: string) =>
  request<{ firstRequest: AiApiFirstRequest | null }>(
    'GET',
    `/keys/${encodeURIComponent(id)}/first-request`,
  );

export const fetchAiApiOverview = (): Promise<AiApiOverview> => request('GET', '?video=1&media=1');

export const createAiApiKey = (
  input: Partial<AiApiAdSource> & {
    name: string;
    monthlyLimitUsd: number;
  },
): Promise<CreateAiApiKeyResponse> => request('POST', '/keys', input);

export const updateAiApiKey = (
  id: string,
  input: { name?: string; monthlyLimitUsd?: number },
): Promise<AiApiKey> => request('PATCH', `/keys/${encodeURIComponent(id)}`, input);

export const deleteAiApiKey = (id: string): Promise<void> =>
  request('DELETE', `/keys/${encodeURIComponent(id)}`);

export const confirmAiApiBilling = (input: { transactionHash?: string }): Promise<AiApiBilling> =>
  request('POST', '/billing/confirm', input);

export const retryAiApiBilling = (): Promise<{ charged: boolean; paused: boolean }> =>
  request('POST', '/billing/retry');

/** Start buying credits. The card is entered on the Stripe page this answers with. */
export const createAiApiCreditsCheckout = (input: {
  amountUsd: number;
}): Promise<{ url: string }> => request('POST', '/credits/checkout', input);

export const setAiApiPaymentMethod = (method: AiApiPaymentMethod): Promise<AiApiBilling> =>
  request('PATCH', '/billing/method', { method });

/**
 * The base URL agents are pointed at, without `/v1`.
 *
 * The backend names a friendlier host once the ingress routes one; until then
 * the proxy lives on the API host itself, under `/accounts/v1/ai`.
 */
export const aiApiBaseUrl = (overview?: Pick<AiApiOverview, 'baseUrl'> | null): string =>
  (overview?.baseUrl ?? `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/ai`).replace(/\/+$/, '');

/** The model the setup lines name: the configured default, else the first one offered. */
export const aiApiSetupModel = (
  overview?: Pick<AiApiOverview, 'defaultModel' | 'models'> | null,
): string => overview?.defaultModel ?? overview?.models[0]?.id ?? '<model>';
