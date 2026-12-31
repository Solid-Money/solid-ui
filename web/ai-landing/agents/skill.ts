// The on-page reader and the public Markdown document use the same instructions.
export const skillPath = '/ai4/skill.md';
export const setupLine = (origin: string) => 'Set up Solid for me: ' + origin + skillPath;

const root = 'https://accounts.solid.xyz/accounts/v1/ai';
const v1 = root + '/v1';
export const skillTitle = 'Connect your agent to Solid';

export const guide = [
  {
    heading: 'Before you start',
    text: 'Use only the instructions for the current agent. If you cannot identify it, ask. Explain the changes and get approval before editing any files. Preserve existing providers and settings, and explain how to undo the changes.',
  },
  {
    heading: 'Choose a key and model',
    text: 'Ask the user to get a key from https://app.solid.xyz/ai-api-3/account and set it locally. Never ask for the key in chat, read it back, log it or write it into a project. Use a local environment variable or the agent’s secret manager. Never make a payment.',
  },
  {
    heading: 'Check availability',
    text: 'Use the model ID the user chose in the Solid dashboard. If they need help choosing, check the current public catalog at https://accounts.solid.xyz/accounts/v1/ai-api/public/pricing without credentials. Suggest a compatible chat model with tool support and show its price. Confirm their choice. If availability is unclear, ask for the exact model ID. Do not invent one.',
  },
  {
    heading: 'Claude Code',
    text:
      'Use a compatible Claude model. Set ANTHROPIC_BASE_URL to ' +
      root +
      ' and have the user set ANTHROPIC_AUTH_TOKEN locally to their Solid key. Set ANTHROPIC_MODEL and ANTHROPIC_DEFAULT_HAIKU_MODEL to the selected model ID. Apply these settings only to the intended Claude Code session.',
  },
  {
    heading: 'Codex',
    text:
      'Use a model that supports the Responses API. In ~/.codex/config.toml, add a [model_providers.solid] table with name = "Solid AI API", base_url = "' +
      v1 +
      '", env_key = "SOLID_AI_API_KEY" and wire_api = "responses". Select model_provider = "solid" and set model to the chosen ID at the top level or in a separate profile. Have the user set SOLID_AI_API_KEY locally.',
  },
  {
    heading: 'OpenCode',
    text:
      'In ~/.config/opencode/opencode.json, add provider.solid with npm set to @ai-sdk/openai-compatible, name set to Solid AI API, options.baseURL set to ' +
      v1 +
      ' and options.apiKey set to the literal reference {env:SOLID_AI_API_KEY}. Add the chosen ID under provider.solid.models with its display name. Select solid/<model-id>, replacing <model-id> with the chosen ID.',
  },
  {
    heading: 'OpenClaw',
    text:
      'In ~/.openclaw/openclaw.json, merge a solid provider into models.providers. Use api "anthropic-messages", authHeader true and baseUrl "' +
      v1 +
      '". Use a local secret reference for apiKey. Register the selected Claude model in models with its id and name, then select solid/<model-id>. Confirm that the resolved endpoint ends in /ai/v1/messages with only one /v1.',
  },
  {
    heading: 'Other agents',
    text:
      'For OpenAI-compatible chat, use ' +
      v1 +
      ' as the base URL, the chosen model ID and a local SOLID_AI_API_KEY reference for bearer authentication. If the client requires a full endpoint, append /chat/completions. Stop if the agent cannot use a custom provider.',
  },
  {
    heading: 'Verify the setup',
    text: 'Check configuration without revealing secrets. Ask before restarting an agent or sending a test request that may use credit. If approved, send one short test. Report the result, the selected provider and model, and how to restore the previous setup.',
  },
];

export const skillMarkdown =
  ['# ' + skillTitle, ...guide.map(({ heading, text }) => '## ' + heading + '\n\n' + text)].join(
    '\n\n',
  ) + '\n';
