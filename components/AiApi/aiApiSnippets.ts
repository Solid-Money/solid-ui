import { aiApiModelIsFree } from './aiApiFormat';

import type { AiApiModel } from '@/lib/types/ai-api';

/** The agents the setup tabs cover, in tab order. */
export type AiApiAgent = 'claude-code' | 'codex' | 'openclaw' | 'opencode' | 'other';

export const AI_API_AGENT_TABS: { id: AiApiAgent; label: string }[] = [
  { id: 'claude-code', label: 'Claude Code' },
  { id: 'codex', label: 'Codex' },
  { id: 'openclaw', label: 'OpenClaw' },
  { id: 'opencode', label: 'OpenCode' },
  { id: 'other', label: 'Other' },
];

/** One code block in a setup guide. */
export interface AiApiSnippetBlock {
  /** What the block is: a shell, a config file's path. */
  label: string;
  /** What the block shows. A long key is shortened to keep the block readable. */
  display: string;
  /** What Copy puts on the clipboard: always the whole key. */
  copy: string;
}

export interface AiApiSetupGuide {
  blocks: AiApiSnippetBlock[];
  hint: string;
}

/** What the guide shows in place of a key it does not have. */
export const AI_API_KEY_PLACEHOLDER = '<your-api-key>';

/** A key by its last characters, which is how the key list knows one too. */
export const maskAiApiKey = (last4: string): string => `sk_solid_ai_…${last4}`;

/**
 * A key as the guides show it. Copy always takes the whole key, so a block with
 * a hidden key is still a working one once pasted.
 */
export const shortenKey = (key: string): string =>
  key === AI_API_KEY_PLACEHOLDER || key.length <= 20 ? key : maskAiApiKey(key.slice(-4));

/** What the help center's setup article starts each app on. Change both together. */
const FIRST_MODEL = 'claude-sonnet-5-5';
const FIRST_CODEX_MODEL = 'gpt-6.1-sol';

/** The model a guide names: the article's, or else the first paid one that can chat. */
export const guideModel = (models: AiApiModel[], agent?: AiApiAgent): string => {
  const wanted = agent === 'codex' ? FIRST_CODEX_MODEL : FIRST_MODEL;
  const { paid, free } = firstCallModels(models, wanted);
  return (paid ?? free)?.id ?? wanted;
};

const block = (label: string, lines: (key: string) => string, key: string): AiApiSnippetBlock => ({
  label,
  display: lines(shortenKey(key)),
  copy: lines(key),
});

/** Pick from the current catalog. Older catalogs have no capability tags. */
export function firstCallModels(models: AiApiModel[], defaultModel: string) {
  const chat = models.filter(m => !m.capabilities?.length || m.capabilities.includes('chat'));
  const free = chat.find(aiApiModelIsFree);
  const paid = chat.filter(m => !aiApiModelIsFree(m));
  return {
    free,
    paid: paid.find(m => m.id === defaultModel) ?? paid[0],
  };
}

// Model IDs come from the live catalog. Quote each shell argument separately.
const shellQuote = (value: string) => `'${value.replace(/'/g, "'\\''")}'`;

export function buildAiApiRequest({
  baseUrl,
  apiKey,
  model,
  freeOnly = false,
}: {
  baseUrl: string;
  apiKey: string;
  model: string;
  freeOnly?: boolean;
}): AiApiSnippetBlock {
  const body = JSON.stringify({
    model,
    messages: [{ role: 'user', content: 'Reply with Hello' }],
    max_tokens: 64,
  });
  return block(
    'Terminal',
    key =>
      [
        `curl ${shellQuote(`${baseUrl}/v1/chat/completions`)}`,
        `  -H ${shellQuote(`Authorization: Bearer ${key}`)}`,
        "  -H 'Content-Type: application/json'",
        ...(freeOnly ? ["  -H 'X-Solid-Free-Only: true'"] : []),
        `  -d ${shellQuote(body)}`,
      ].join(' \\\n'),
    apiKey,
  );
}

/**
 * OpenCode's config for the Solid provider: every model the key can call,
 * under its own name, and `model` to start on. The key stays out of the file —
 * OpenCode reads it from the environment — so the file is safe to keep in a
 * project.
 *
 * `model` is listed even when the list doesn't have it (the list is empty
 * until the overview loads), since OpenCode only starts on a model its
 * provider names.
 */
const openCodeConfig = (v1: string, model: string, models: { id: string; name: string }[]) => {
  const listed = models.some(entry => entry.id === model)
    ? models
    : [...models, { id: model, name: model }];
  return JSON.stringify(
    {
      $schema: 'https://opencode.ai/config.json',
      provider: {
        solid: {
          npm: '@ai-sdk/openai-compatible',
          name: 'Solid AI API',
          options: { baseURL: v1, apiKey: '{env:SOLID_AI_API_KEY}' },
          models: Object.fromEntries(listed.map(entry => [entry.id, { name: entry.name }])),
        },
      },
      model: `solid/${model}`,
    },
    null,
    2,
  );
};

/**
 * The setup for each agent, from the base URL (without `/v1`), a key — the
 * real one on the key-ready screen, a placeholder in the guide — the model to
 * start with, and every model the key can call, for agents whose config lists
 * them (OpenCode).
 *
 * Anthropic-style clients (Claude Code, OpenClaw's `anthropic-messages`) take
 * the root and add `/v1` themselves; OpenAI-style ones (Codex, OpenCode,
 * everything else) are given the `/v1` base.
 */
export function buildAiApiSetupGuide(params: {
  agent: AiApiAgent;
  baseUrl: string;
  apiKey: string;
  model: string;
  models: { id: string; name: string }[];
}): AiApiSetupGuide {
  const { baseUrl, apiKey, model, models } = params;
  const v1 = `${baseUrl}/v1`;

  switch (params.agent) {
    case 'claude-code':
      return {
        blocks: [
          block(
            'Terminal',
            key =>
              [
                `export ANTHROPIC_BASE_URL=${baseUrl}`,
                `export ANTHROPIC_AUTH_TOKEN=${key}`,
                `export ANTHROPIC_MODEL=${model}`,
                // Claude Code's background work runs on its own small model;
                // pointing it here keeps every request on this key.
                `export ANTHROPIC_DEFAULT_HAIKU_MODEL=${model}`,
                'claude',
              ].join('\n'),
            apiKey,
          ),
        ],
        hint: 'Run this in the terminal on the computer where Claude Code runs, then use it as usual.',
      };

    case 'codex':
      return {
        blocks: [
          block(
            '~/.codex/config.toml',
            () =>
              [
                `model = "${model}"`,
                'model_provider = "solid"',
                '',
                '[model_providers.solid]',
                'name = "Solid AI API"',
                `base_url = "${v1}"`,
                'env_key = "SOLID_AI_API_KEY"',
                'wire_api = "responses"',
              ].join('\n'),
            apiKey,
          ),
          block('Then run', key => [`export SOLID_AI_API_KEY=${key}`, 'codex'].join('\n'), apiKey),
        ],
        hint: 'Add this to your Codex config, then start Codex from the same terminal.',
      };

    case 'openclaw':
      return {
        blocks: [
          block(
            '~/.openclaw/openclaw.json',
            key =>
              [
                '"solid": {',
                `  "baseUrl": "${v1}",`,
                `  "apiKey": "${key}",`,
                '  "authHeader": true,',
                '  "api": "anthropic-messages"',
                '}',
              ].join('\n'),
            apiKey,
          ),
          block(
            'Then run',
            () => [`openclaw models set "solid/${model}"`, 'openclaw gateway restart'].join('\n'),
            apiKey,
          ),
        ],
        hint: 'Add this under models.providers in your OpenClaw config. Hermes works the same way, in ~/.hermes/config.yaml.',
      };

    case 'opencode':
      return {
        blocks: [
          block(
            '~/.config/opencode/opencode.json',
            () => openCodeConfig(v1, model, models),
            apiKey,
          ),
          block(
            'Then run',
            key => [`export SOLID_AI_API_KEY=${key}`, 'opencode'].join('\n'),
            apiKey,
          ),
        ],
        hint: 'Save this as opencode.json in your project, or in ~/.config/opencode/ for every project, then start OpenCode from the same terminal.',
      };

    default:
      return {
        blocks: [buildAiApiRequest({ baseUrl, apiKey, model })],
        hint: `Any agent that speaks the OpenAI or Anthropic API works: use ${v1} as the base URL and your key as the API key.`,
      };
  }
}
