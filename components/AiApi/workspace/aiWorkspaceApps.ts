import type { AiApiAgent } from '@/components/AiApi/aiApiSnippets';
import type { AssetPath } from '@/lib/assets';

/** An app a key can be used in, and how its guide is shown. */
export interface AiWorkspaceApp {
  id: string;
  label: string;
  color: string;
  mark?: AssetPath;
  /** A coding agent with lines to paste, or steps in the app's own settings. */
  guide: { agent: AiApiAgent } | { steps: string[]; needsModel: boolean };
}

/**
 * Settings names are the apps' own, read in their docs in December 2026:
 * docs.cline.bot, kilo.ai/docs and docs.openwebui.com. Cursor is left out: it
 * sends its own request format to a custom URL, which our API doesn't take.
 */
export const AI_WORKSPACE_APPS: AiWorkspaceApp[] = [
  {
    id: 'claude-code',
    label: 'Claude Code',
    color: '#D97757',
    mark: 'images/ai-api/agent-claude-code.svg',
    guide: { agent: 'claude-code' },
  },
  {
    id: 'codex',
    label: 'Codex',
    color: '#5B6BFF',
    mark: 'images/ai-api/agent-codex.svg',
    guide: { agent: 'codex' },
  },
  {
    id: 'openclaw',
    label: 'OpenClaw',
    color: '#D93636',
    mark: 'images/ai-api/agent-openclaw.svg',
    guide: { agent: 'openclaw' },
  },
  {
    id: 'opencode',
    label: 'OpenCode',
    color: '#000000',
    mark: 'images/ai-api/agent-opencode.svg',
    guide: { agent: 'opencode' },
  },
  {
    id: 'cline',
    label: 'Cline',
    color: '#000000',
    mark: 'images/ai-api/agent-cline.svg',
    guide: {
      needsModel: true,
      steps: [
        'Open Cline’s settings with the gear icon.',
        'Under API Provider, choose OpenAI Compatible.',
        'Paste the base URL, your API key and a model ID.',
      ],
    },
  },
  {
    id: 'kilo-code',
    label: 'Kilo Code',
    color: '#000000',
    mark: 'images/ai-api/agent-kilo-code.svg',
    guide: {
      needsModel: true,
      steps: [
        'In Kilo Code’s settings, open Providers and add a custom provider.',
        'Under Provider API, choose OpenAI Compatible.',
        'Paste the base URL and your API key, then choose a model.',
      ],
    },
  },
  {
    id: 'open-webui',
    label: 'Open WebUI',
    color: '#000000',
    mark: 'images/ai-api/agent-open-webui.svg',
    guide: {
      needsModel: false,
      steps: [
        'Open Admin Settings, then Connections, then OpenAI.',
        'Add a connection.',
        'Paste the base URL and your API key, then save. The models appear in the model list.',
      ],
    },
  },
  { id: 'other', label: 'Other app', color: '#94F27F', guide: { agent: 'other' } },
];
