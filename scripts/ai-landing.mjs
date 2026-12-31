/**
 * Builds the lightweight key-first landing pages at /ai-api-3, /ai2, /ai3 and /ai4.
 *
 * The app's web export is a single bundle of several megabytes, which a visitor
 * from an ad shouldn't have to wait for. This builds the same page, from the
 * same components, on a few plain HTML stand-ins for React Native
 * (web/ai-landing), and draws it into the HTML ahead of time. The app opens at
 * `/ai-api-3/dashboard`, or on this address for what only it can do: coming
 * back from Stripe, an emailed key link, finding a key.
 *
 * Run by scripts/export-web.mjs, not from package.json: the native fingerprint
 * hashes the scripts there.
 *
 *   node scripts/ai-landing.mjs [dist]
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// These come with tailwindcss and @wagmi/cli, at the versions in the lockfile.
import * as esbuild from 'esbuild';
import postcss from 'postcss';
import postcssImport from 'postcss-import';
import tailwindcss from 'tailwindcss';
import loadConfig from 'tailwindcss/loadConfig.js';

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const LANDING = path.join(ROOT, 'web/ai-landing');
const DIST = path.resolve(process.argv[2] ?? 'dist');
const PUBLIC = '/_expo/static/ai-landing/';
const OUT = path.join(DIST, PUBLIC);
const PAGE = path.join(DIST, 'ai-api-3.html');
/** The same page at its other address. */
const ALSO = path.join(DIST, 'ai2.html');
const TEMP = path.join(ROOT, 'node_modules/.cache/ai-landing');

const shim = name => path.join(LANDING, 'shims', name);
const STAND_INS = {
  'react-native': shim('react-native.tsx'),
  'react-native-svg': shim('svg.tsx'),
  'react-native-reanimated': shim('reanimated.tsx'),
  'expo-image': shim('expo.tsx'),
  'expo-linear-gradient': shim('expo.tsx'),
  'expo-router': shim('expo.tsx'),
  'expo-router/head': shim('expo.tsx'),
  'expo-clipboard': shim('expo.tsx'),
  'expo-web-browser': shim('expo.tsx'),
  'react-native-safe-area-context': shim('expo.tsx'),
  '@rn-primitives/slot': shim('react-native.tsx'),
  nativewind: shim('app.ts'),
  // For lib/config, which also has the app's chains and contracts.
  'viem/chains': shim('app.ts'),
  '@/lib/utils/safeModules': shim('app.ts'),
  '@/lib/utils': shim('app.ts'),
  '@/lib/assets': shim('app.ts'),
  '@/lib/api': shim('app.ts'),
  '@/lib/analytics': shim('app.ts'),
  '@/components/AiApi/keyFirst/AiKeyFirstSheet': shim('app.ts'),
  '@/components/AiApi/AiKeyResult': shim('app.ts'),
};
const EXTENSIONS = ['.web.tsx', '.web.ts', '.tsx', '.ts', '.web.js', '.mjs', '.js', '.json'];

const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);
const assetHashes = () => {
  const folder = path.join(ROOT, 'assets/images/ai-api');
  return Object.fromEntries(
    readdirSync(folder, { recursive: true })
      .filter(file => /\.(svg|png|webp)$/.test(file))
      .map(file => [`images/ai-api/${file}`, hash(path.join(folder, file))]),
  );
};

const resolver = {
  name: 'ai-landing',
  setup(build) {
    build.onResolve({ filter: /.*/ }, args => {
      if (args.pluginData === 'resolved') return;
      if (args.path === 'landing:asset-hashes') return { path: args.path, namespace: 'landing' };
      if (args.path in STAND_INS) return { path: STAND_INS[args.path] };
      if (args.path === '@sentry/react-native') return { path: shim('sentry.ts') };
      if (args.path.startsWith('@/')) {
        return build.resolve(`./${args.path.slice(2)}`, {
          kind: args.kind,
          resolveDir: ROOT,
          pluginData: 'resolved',
        });
      }
    });
    // Zod's error messages in every language: nobody is shown one here.
    build.onLoad({ filter: /zod\/v4\/locales\/index\.js$/ }, () => ({
      contents: `export { default as en } from './en.js'`,
      resolveDir: path.join(ROOT, 'node_modules/zod/v4/locales'),
    }));
    // It re-exports types, which are gone by now.
    build.onLoad({ filter: /analytics-react-native\/lib\/module\/types\.js$/ }, () => ({
      contents: 'export {}',
    }));
    build.onLoad({ filter: /.*/, namespace: 'landing' }, () => ({
      contents: `export const assetHashes = ${JSON.stringify(assetHashes())}`,
    }));
  },
};

const define = {
  __DEV__: 'false',
  global: 'globalThis',
  'process.env': '{}',
  'process.env.NODE_ENV': '"production"',
  'process.env.EXPO_OS': '"web"',
};
for (const [name, value] of Object.entries(process.env)) {
  if (/^EXPO_PUBLIC_\w+$/.test(name)) define[`process.env.${name}`] = JSON.stringify(value);
}

const shared = {
  absWorkingDir: ROOT,
  bundle: true,
  define,
  jsx: 'automatic',
  legalComments: 'none',
  loader: {
    '.png': 'file',
    '.webp': 'file',
    '.svg': 'file',
    '.ttf': 'file',
    '.js': 'jsx',
    '.mjs': 'jsx',
  },
  assetNames: '[name]-[hash]',
  logLevel: 'warning',
  mainFields: ['browser', 'module', 'main'],
  minify: true,
  outdir: OUT,
  plugins: [resolver],
  publicPath: PUBLIC,
  resolveExtensions: EXTENSIONS,
  tsconfigRaw: {},
};

if (!existsSync(PAGE)) throw new Error(`[ai-landing] ${PAGE} not found: run the web export first`);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
mkdirSync(TEMP, { recursive: true });

const buildClient = async (entry, name) => {
  const client = await esbuild.build({
    ...shared,
    entryPoints: { [name]: path.join(LANDING, entry) },
    entryNames: '[name]-[hash]',
    chunkNames: '[name]-[hash]',
    format: 'esm',
    metafile: true,
    splitting: true,
    target: ['es2020', 'safari15'],
  });
  const script = Object.keys(client.metafile.outputs)
    .map(file => path.basename(file))
    .find(file => file.startsWith(name + '-') && file.endsWith('.js'));
  if (!script) throw new Error(`[ai-landing] No script for ${name}`);
  return { script, metafile: client.metafile };
};

// Each page has its own script and loads only the artwork it needs.
const client = await buildClient('client.tsx', 'client');
const savings = await buildClient('savings/client.tsx', 'savings');
const agents = await buildClient('agents/client.tsx', 'agents');
if (process.env.AI_LANDING_META) {
  writeFileSync(process.env.AI_LANDING_META, JSON.stringify(client.metafile));
}
const { script } = client;

// The page as it is before the prices load, drawn once for each layout.
const drawer = path.join(TEMP, 'prerender.cjs');
await esbuild.build({
  ...shared,
  outdir: undefined,
  outfile: drawer,
  entryPoints: [path.join(LANDING, 'prerender.tsx')],
  format: 'cjs',
  mainFields: ['module', 'main'],
  platform: 'node',
  minify: false,
  // Only their addresses are wanted: the client build has written the files.
  write: true,
});
const { draw, drawSavings, skillMarkdown, skillPath } = require(drawer);

const FONTS = { 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold' };
const fonts = Object.entries(FONTS).map(([weight, name]) => {
  const family = `MonaSans_${weight}${name}`;
  const file = require.resolve(`@expo-google-fonts/mona-sans/${weight}${name}/${family}.ttf`);
  const kept = `${family}-${hash(file)}.ttf`;
  writeFileSync(path.join(OUT, kept), readFileSync(file));
  return { family, weight, url: PUBLIC + kept, preload: weight === '400' || weight === '600' };
});

const used = Object.keys(client.metafile.inputs).filter(file =>
  /^(app|components|web)\/.*\.tsx?$/.test(file),
);
const input = path.join(LANDING, 'landing.css');
const tailwindConfig = loadConfig(path.join(ROOT, 'tailwind.config.js'));
const processed = await postcss([
  postcssImport(),
  tailwindcss({ ...tailwindConfig, content: used.map(file => path.join(ROOT, file)) }),
]).process(readFileSync(input, 'utf8'), { from: input });
const { code: css } = await esbuild.transform(processed.css, { loader: 'css', minify: true });
const fontFaces = fonts
  .map(
    ({ family, url }) =>
      `@font-face{font-family:${family};src:url(${url}) format("truetype");font-display:swap}`,
  )
  .join('');

/** Lets a reader zoom in, which the app's own viewport refuses. */
const zoomable = page => page.replace(/, maximum-scale=1, user-scalable=no/, '');

const html = zoomable(readFileSync(PAGE, 'utf8'));
const workspace = path.join(DIST, 'ai-api-3');
for (const file of existsSync(workspace) ? readdirSync(workspace) : []) {
  if (!file.endsWith('.html')) continue;
  const page = path.join(workspace, file);
  writeFileSync(page, zoomable(readFileSync(page, 'utf8')));
}
const appScripts = [...html.matchAll(/<script src="([^"]+)" defer><\/script>/g)].map(m => m[1]);
const appStyles = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map(m => m[1]);
if (!appScripts.length) throw new Error('[ai-landing] the app’s scripts were not found');

// Runs before anything is drawn. A link the app has to answer opens it here, and
// then the page's own script stays out: it would take the key link's token.
const appFiles = `window.__SOLID_APP__=${JSON.stringify({ scripts: appScripts, styles: appStyles })};`;
const opener = `
${appFiles}
(function(){var q=new URLSearchParams(location.search),d=document,a=window.__SOLID_APP__;
var add=function(tag,props){var e=d.createElement(tag);for(var k in props)e[k]=props[k];d.head.appendChild(e)};
if(!q.has("credits")&&!q.has("view")&&!/^#replace=/.test(location.hash)){
add("script",{type:"module",src:"${PUBLIC}${script}"});return}
add("style",{textContent:"#root>*{visibility:hidden}"});
a.styles.forEach(function(href){add("link",{rel:"stylesheet",href:href})});
d.addEventListener("DOMContentLoaded",function(){d.getElementById("root").textContent="";
d.querySelectorAll("style").forEach(function(s){if(/#root>\\*/.test(s.textContent))s.remove()});
a.scripts.forEach(function(src){add("script",{src:src,async:false})})})})();`;

const root = html.indexOf('<div id="root">');
const bodyEnd = html.indexOf('</body>');
if (root < 0 || bodyEnd < 0) throw new Error('[ai-landing] the page has no root');
const noscript = html.slice(root, bodyEnd).match(/<noscript>[\s\S]*?<\/noscript>/)?.[0] ?? '';
const head = html
  .slice(0, html.indexOf('</head>'))
  .replace(/<script type="module">[^<]*__EXPO_ROUTER_HYDRATE__[^<]*<\/script>/, '')
  .replace(/<style id="react-native-stylesheet">[\s\S]*?<\/style>/, '')
  .replace(/<link rel="(preload|stylesheet)" href="\/_expo\/static\/css\/[^>]*>/g, '')
  .replace(/<link rel="preconnect"[^>]*>/g, '');
const headOpen = head.indexOf('>', head.indexOf('<head')) + 1;
const api = process.env.EXPO_PUBLIC_FLASH_API_BASE_URL;

function documentHtml(bootstrap, styles, content) {
  return [
    head.slice(0, headOpen),
    `<script>${bootstrap}</script>`,
    head.slice(headOpen),
    api ? `<link rel="preconnect" href="${new URL(api).origin}" crossorigin="anonymous"/>` : '',
    ...fonts
      .filter(font => font.preload)
      .map(
        ({ url }) =>
          `<link rel="preload" href="${url}" as="font" type="font/ttf" crossorigin="anonymous"/>`,
      ),
    `<style>${styles}</style>`,
    '</head><body>',
    '<div id="root">',
    content,
    '</div>',
    noscript,
    '</body></html>',
  ].join('\n');
}

const original = documentHtml(
  opener,
  fontFaces + css,
  [
    `<div class="drawn-desktop">${draw(1280)}</div>`,
    `<div class="drawn-phone">${draw(390)}</div>`,
  ].join('\n'),
);
writeFileSync(PAGE, original);
writeFileSync(ALSO, original);

// /ai3 and /ai4 are landing pages. Let the existing app handle recovery and
// checkout returns before the marketing script can read the URL.
const savingsOpener = script => `${appFiles}
(function(){
var q=new URLSearchParams(location.search);
if(q.has("credits")||q.has("view")||/^#replace=/.test(location.hash)){
  location.replace("/ai-api-3"+location.search+location.hash);return
}
var s=document.createElement("script");
s.type="module";s.src="${PUBLIC}${script}";document.head.appendChild(s);
})();`;
const savingsFonts = fonts
  .filter(font => font.weight !== '700')
  .map(
    ({ weight, url }) =>
      `@font-face{font-family:"Mona Sans";font-weight:${weight};src:url(${url}) format("truetype");font-display:swap}`,
  )
  .join('');
const savingsCss = await esbuild.transform(
  readFileSync(path.join(LANDING, 'savings/page.css'), 'utf8'),
  { loader: 'css', minify: true },
);
const savingsPage = path.join(DIST, 'ai3.html');
writeFileSync(
  savingsPage,
  documentHtml(savingsOpener(savings.script), savingsFonts + savingsCss.code, drawSavings()),
);

const agentCss = await esbuild.transform(
  readFileSync(path.join(LANDING, 'agents/page.css'), 'utf8'),
  { loader: 'css', minify: true },
);
const skillFile = path.join(DIST, skillPath);
mkdirSync(path.dirname(skillFile), { recursive: true });
writeFileSync(skillFile, skillMarkdown);
// /ai4 is served from a shared price snapshot. Compile the renderer with
// the exact same web-only aliases, asset URLs and public config as its client.
const serverDir = path.join(ROOT, 'web-build/ai4');
const renderer = path.join(serverDir, 'render.cjs');
await esbuild.build({
  ...shared,
  outdir: undefined,
  outfile: renderer,
  entryPoints: [path.join(LANDING, 'agents/render.tsx')],
  format: 'cjs',
  mainFields: ['module', 'main'],
  platform: 'node',
});
const { applyAiPreview } = require('./ai-api-link-preview.js');
const { fetchSnapshot, renderAgents } = require(renderer);
const template = applyAiPreview(
  documentHtml(
    savingsOpener(agents.script),
    savingsFonts + savingsCss.code + agentCss.code,
    '<!--ai4-->',
  ),
  'ai4',
);
const seed = api
  ? await fetchSnapshot().catch(() => {
      console.warn('[ai4] Build snapshot unavailable. Prices will refresh at runtime.');
    })
  : undefined;
writeFileSync(path.join(serverDir, 'page.json'), JSON.stringify({ template, seed }));

// Keep plain static exports usable locally. A static /ai4 on Vercel would
// shadow the exact rewrite and could keep showing the build's rates forever.
const agentHtml = renderAgents(template, seed);
if (process.env.VERCEL !== '1') writeFileSync(path.join(DIST, 'ai4.html'), agentHtml);

const kb = file => Math.round(readFileSync(file).length / 1024);
console.log(`[ai-landing] page ${kb(PAGE)} KB, script ${kb(path.join(OUT, script))} KB`);
console.log(
  `[ai-landing] /ai3 page ${kb(savingsPage)} KB, script ${kb(path.join(OUT, savings.script))} KB` +
    `\n[ai-landing] /ai4 page ${Math.round(Buffer.byteLength(agentHtml) / 1024)} KB, script ${kb(path.join(OUT, agents.script))} KB`,
);
