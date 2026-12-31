import type { AiApiModel } from '@/lib/types/ai-api';

export const ANTSEED_DOCS_URL = 'https://antseed.com/docs/overview/';

const ANTSEED_STATS_ORIGIN = 'https://antseedstats.com';

// AntSeedStats uses canonical slugs that can differ from the IDs Solid accepts.
const antseedModelSlugs = new Map([
  ['claude-opus-5-5', 'claude-opus-5-5'],
  ['claude-sonnet-5-5', 'claude-sonnet-5-5'],
  ['deepseek-v4-1-flash', 'deepseek-v4-1-flash'],
  ['deepseek-v41-flash', 'deepseek-v4-1-flash'],
  ['glm-5-3-flash', 'z-ai-glm-5-3-flash'],
  ['glm-5-3', 'z-ai-glm-5-3'],
  ['gpt-6-1-sol', 'openai-gpt-61-sol'],
  ['kimi-k3', 'kimi-k3'],
  ['openai-gpt-61-sol', 'openai-gpt-61-sol'],
  ['z-ai-glm-5-3', 'z-ai-glm-5-3'],
  ['claude-fable-5', 'claude-fable-5'],
  ['claude-fable-5-1', 'claude-fable-5-1'],
  ['claude-haiku-5-5', 'claude-haiku-5-5'],
  ['claude-opus-4-5', 'claude-opus-4-5'],
  ['claude-opus-4-6', 'claude-opus-4-6'],
  ['claude-opus-4-7', 'claude-opus-4-7'],
  ['claude-opus-4-8', 'claude-opus-4-8'],
  ['claude-opus-5', 'claude-opus-5'],
  ['claude-sonnet-4-6', 'claude-sonnet-4-6'],
  ['claude-sonnet-5', 'claude-sonnet-5'],
  ['deepseek-v3-2', 'deepseek-v3.2'],
  ['deepseek-v4-flash-0731', 'deepseek-v4-flash-0731'],
  ['deepseek-v4-pro', 'deepseek-v4-pro'],
  ['deepseek-v4-pro-0813', 'deepseek-v4-pro-0813'],
  ['deepseek-v4-1-flash-1017', 'deepseek-v4-1-flash-1017'],
  ['gemini-3-flash-preview', 'gemini-3-flash-preview'],
  ['gemini-3-1-pro-preview', 'gemini-3-1-pro-preview'],
  ['gemini-3-5-flash', 'gemini-3-5-flash'],
  ['gemini-3-8-flash', 'gemini-3-8-flash'],
  ['glm-4-7', 'zai-org-glm-4.7'],
  ['glm-5-turbo', 'z-ai-glm-5-turbo'],
  ['glm-5-1', 'zai-org-glm-5-1'],
  ['glm-5-2', 'zai-org-glm-5-2'],
  ['google-gemma-4-26b-a4b-it', 'google-gemma-4-26b-a4b-it'],
  ['google-gemma-4-31b-instruct', 'google-gemma-4-31b-it'],
  ['google-gemma-4-31b-it', 'google-gemma-4-31b-it'],
  ['gpt-5-4', 'openai-gpt-54'],
  ['gpt-5-4-mini', 'openai-gpt-54-mini'],
  ['gpt-5-5', 'openai-gpt-55'],
  ['gpt-5-6-luna', 'openai-gpt-56-luna'],
  ['gpt-5-6-sol', 'openai-gpt-56-sol'],
  ['gpt-5-6-terra', 'openai-gpt-56-terra'],
  ['gpt-6-astra', 'openai-gpt-6-astra'],
  ['gpt-6-luna', 'openai-gpt-6-luna'],
  ['gpt-6-sol', 'openai-gpt-6-sol'],
  ['gpt-6-1-terra', 'openai-gpt-61-terra'],
  ['grok-4-3', 'grok-4-3'],
  ['kimi-k2-6', 'kimi-k2-6'],
  ['kimi-k2-7-code', 'kimi-k2-7-code'],
  ['kimi-k3-1-pro', 'kimi-k3-1-pro'],
  ['minimax-m3', 'minimax-m3'],
  ['minimax-m3-1-flash', 'minimax-m3-1-flash'],
  ['mistral-small-3-2-24b-instruct', 'mistral-small-3-2-24b-instruct'],
  ['nvidia-nemotron-3-5-lightning-30b-a3b', 'nvidia-nemotron-3-5-lightning-30b-a3b'],
  ['gpt-oss-120b', 'gpt-oss-120b'],
  ['qwen-3-8-max', 'qwen-3-8-max'],
  ['qwen3-6-35b-a3b', 'qwen3-6-35b-a3b'],
  ['qwen3-6-27b', 'qwen3-6-27b'],
  ['qwen3-coder-480b-turbo', 'qwen3-coder-480b-a35b-instruct-turbo'],
  ['qwen3-8-27b', 'qwen3-8-27b'],
]);

const modelKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[.\s]+/g, '-');

export const getAntseedModelSlug = (model: Pick<AiApiModel, 'id' | 'name'>) => {
  const id = model.id.slice(model.id.lastIndexOf('/') + 1);
  return antseedModelSlugs.get(modelKey(id)) ?? antseedModelSlugs.get(modelKey(model.name));
};

export const getAntseedModelUrl = (model: Pick<AiApiModel, 'id' | 'name'>): `https://${string}` => {
  const id = model.id.slice(model.id.lastIndexOf('/') + 1);
  const slug = getAntseedModelSlug(model);
  return slug
    ? `${ANTSEED_STATS_ORIGIN}/models/${slug}`
    : `${ANTSEED_STATS_ORIGIN}/network?q=${encodeURIComponent(model.name.trim() || id)}`;
};

/** The help center's setup article: what "Docs" opens. */
export const AI_API_DOCS_URL = 'https://support.solid.xyz/articles/solid-ai-api-setup-guides';
