// Loopback-only public preview. Never forward browser credentials or protected API calls.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import serveStatic from 'serve-static';

const port = Number(process.env.AI_PAGE_PORT || 8100);
const root = process.argv[2];
if (
  !root ||
  !readFileSync(root + '/ai.html', 'utf8').includes('_expo') ||
  readFileSync(root + '/ai.html', 'utf8').includes('/demo/')
)
  throw Error('Supply a clean Expo web export directory');
const assets = serveStatic(root, { index: false, redirect: false });
const pricingPath = '/accounts/v1/ai-api/public/pricing';
const aliases = JSON.parse(
  readFileSync(new URL('./ai-openrouter-ids.json', import.meta.url), 'utf8'),
);
async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(7000), redirect: 'error' });
  if (!res.ok) throw Error('Could not load public catalog');
  return res.json();
}
let expires = 0,
  benchmarks;
async function prices() {
  if (!benchmarks || Date.now() > expires) {
    expires = Date.now() + 60_000;
    benchmarks = get('https://openrouter.ai/api/v1/models')
      .then(({ data }) => new Map(data.map(m => [m.id, m.pricing])))
      .catch(() => new Map());
  }
  const [catalog, refs] = await Promise.all([
    get('https://accounts.solid.xyz' + pricingPath),
    benchmarks,
  ]);
  for (const model of catalog.models) {
    const ref = refs.get(aliases[model.id]);
    if (
      !ref ||
      model.openRouterInputUsdPerMTok != null ||
      model.veniceInputUsdPerMTok != null ||
      !ref.prompt ||
      !ref.completion
    )
      continue;
    const input = Number(ref.prompt) * 1e6,
      output = Number(ref.completion) * 1e6;
    if (Number.isFinite(input) && input > 0 && Number.isFinite(output) && output >= 0) {
      model.openRouterInputUsdPerMTok = input;
      model.openRouterOutputUsdPerMTok = output;
    }
  }
  return catalog;
}
createServer(async (req, res) => {
  const fail = () => {
    res.writeHead(404);
    res.end();
  };
  if (
    !['localhost', '127.0.0.1'].some(host => req.headers.host === host + ':' + port) ||
    !['GET', 'HEAD'].includes(req.method)
  )
    return fail();
  const path = req.url.split('?')[0];
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "script-src 'self' 'unsafe-inline'; connect-src 'self' https://antseedstats.com data: blob:; frame-ancestors 'none'; form-action 'none'",
  );
  if (path === pricingPath) {
    try {
      const data = await prices();
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    } catch {
      res.writeHead(502);
      res.end();
    }
    return;
  }
  if (['/', '/ai', '/ai/', '/rewards/ai-api', '/onboarding'].includes(path)) {
    if (path !== '/ai') {
      res.writeHead(302, { Location: '/ai' });
      res.end();
      return;
    }
    req.url = '/ai.html';
  } else if (!/^\/(assets\/|_expo\/|favicon\.ico|solid-logo-4x\.png)/.test(path)) return fail();
  assets(req, res, fail);
}).listen(port, '127.0.0.1', () =>
  console.log('Live public catalog on http://localhost:' + port + '/ai'),
);
