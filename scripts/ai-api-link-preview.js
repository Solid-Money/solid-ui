// Expo exports the root document's metadata on every path. As with invite
// links, set these on the exported page so clients without JS see them too.
const { existsSync, readFileSync, writeFileSync } = require('node:fs');
const { applyInvitePreview: applySocialTags } = require('./invite-link-preview');

const url = 'https://app.solid.xyz/ai';
function applyAiPreview(html) {
  return applySocialTags(html, {
    title: 'Solid AI API | One key for Claude, GPT and Gemini',
    description:
      'Compare AI model prices, get your API key and connect Claude Code, Codex or your own agent. Pay as you go from your Solid Wallet.',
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
  const file = process.argv[2] ?? 'dist/ai.html';
  if (existsSync(file)) writeFileSync(file, applyAiPreview(readFileSync(file, 'utf8')));
}
