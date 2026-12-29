// Expo exports the root document's metadata on every path. As with invite
// links, set these on the exported page so clients without JS see them too.
const { existsSync, readFileSync, writeFileSync } = require('node:fs');
const { applyInvitePreview: applySocialTags } = require('./invite-link-preview');

// `/ai-key` sells the same key without a Solid account.
const PAGES = ['ai', 'ai-key'];
function applyAiPreview(html, page = 'ai') {
  const url = `https://app.solid.xyz/${page}`;
  return applySocialTags(html, {
    title: 'Solid AI API | Up to 70% off paid AI models',
    description:
      'Compare AI model prices and save on select paid models. Connect Claude Code, Codex or your own agent with one API key.',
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
  for (const page of PAGES) {
    const file = `dist/${page}.html`;
    if (existsSync(file)) writeFileSync(file, applyAiPreview(readFileSync(file, 'utf8'), page));
  }
}
