// Expo exports the root document's metadata on every path. As with invite
// links, set these on the exported page so clients without JS see them too.
const { existsSync, readFileSync, writeFileSync } = require('node:fs');
const { applyInvitePreview: applySocialTags } = require('./invite-link-preview');

// `/ai-api-2` sells the same key without a Solid account. `/ai-key` is its first address.
// `/ai-api-3` gives the key first and takes the card after; `/ai2` is the same page.
const PAGES = {
  ai: 'ai',
  ai2: 'ai2',
  ai3: 'ai3',
  ai4: 'ai4',
  'ai-api-2': 'ai-api-2',
  'ai-api-3': 'ai-api-3',
  'ai-key': 'ai-api-2',
};
function applyAiPreview(html, page = 'ai') {
  const url = `https://app.solid.xyz/${page}`;
  return applySocialTags(html, {
    title:
      page === 'ai4'
        ? 'Solid AI API | Save on AI agent runs'
        : page === 'ai3'
          ? 'Solid AI API | Compare open model prices'
          : 'Solid AI API | Up to 70% off paid AI models',
    description:
      page === 'ai4'
        ? 'Compare model prices with OpenRouter and connect your agents to one prepaid balance. Set a monthly budget for each key.'
        : page === 'ai3'
          ? 'Compare the cost of GLM, DeepSeek, Kimi, MiniMax and Qwen on Solid and OpenRouter. Use one prepaid API key.'
          : 'Compare AI model prices and save on select paid models. Connect Claude Code, Codex or your own agent with one API key.',
    image: 'https://app.solid.xyz/assets/images/solid-open-graph-v2.jpg',
  })
    .replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${url}"/>`)
    .replace(
      /<meta property="og:url" content="[^"]*"\s*\/?>/,
      `<meta property="og:url" content="${url}"/>`,
    );
}

module.exports = { applyAiPreview };
if (require.main === module) {
  for (const [route, page] of Object.entries(PAGES)) {
    const file = `dist/${route}.html`;
    if (existsSync(file)) writeFileSync(file, applyAiPreview(readFileSync(file, 'utf8'), page));
  }
}
