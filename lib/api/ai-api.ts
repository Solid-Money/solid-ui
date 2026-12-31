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
  updatedAt: z.string().optional().catch(undefined),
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
export const fetchAiApiPricing = () => loadPublicPricing();

export const loadPublicPricing = async (signal?: AbortSignal): Promise<AiApiPublicPricing> => {
  const response = await fetch(endpoint('/public/pricing?video=1&media=1'), {
    credentials: 'omit',
    signal,
  });
  if (!response.ok) throw response;
  return publicPricing.parse(await response.json());
};

const agentPrompt = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(['prompt', 'connector']),
  /** A prompt: the line to paste. A connector: the sentence that says where the URL goes. */
  text: z.string(),
  /** What Copy puts on the clipboard: the prompt, or the connector's URL. */
  copy: z.string().min(1),
});
const agentSetup = z.object({
  enabled: z.boolean(),
  setupUrl: z.string(),
  // One the page can't show is left out, not the whole list.
  agents: z.array(z.unknown()).transform(rows =>
    rows.flatMap(row => {
      const parsed = agentPrompt.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    }),
  ),
});

export type AiApiAgentPrompt = z.infer<typeof agentPrompt>;
export type AiApiAgentSetup = z.infer<typeof agentSetup>;

/** The /ai3 card that sets up a coding agent, or a chat app's connector. Public, like the prices. */
export const fetchAiApiAgentSetup = async (): Promise<AiApiAgentSetup> => {
  const response = await fetch(endpoint('/public/agent'), { credentials: 'omit' });
  if (!response.ok) throw response;
  return agentSetup.parse(await response.json());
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
