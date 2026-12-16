/**
 * Writes the device-check page the iOS and Android apps open in a WebView when
 * App Check gives them no token (Play Integrity missing or refused, App Attest
 * failing): a Cloudflare Turnstile challenge whose token the app sends instead.
 * See lib/deviceCheckFallback.ts.
 *
 * It is a real page on the web app's own host (app.solid.xyz/device-check)
 * because Cloudflare supports Turnstile in a WebView only on an https page from
 * a hostname the widget lists. The backend accepts a Turnstile token only when
 * Cloudflare says it was solved on that host (TURNSTILE_ALLOWED_HOSTNAMES).
 *
 * The site key comes from EXPO_PUBLIC_TURNSTILE_SITE_KEY, the same one the web
 * app uses, so it is written in at build time. scripts/export-web.mjs runs it
 * after `expo export -p web`.
 *
 * CommonJS so the pure helper can be unit-tested under jest-expo, which does
 * not transform ESM `.mjs` sources.
 */
const { existsSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const TURNSTILE_SCRIPT =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad';

/**
 * Inside a <script>, JSON.stringify alone would let `</script>` or `<!--` in
 * the value end the element; escaping `<` keeps the value a plain string.
 */
const scriptString = value => JSON.stringify(String(value)).replace(/</g, '\\u003c');

/**
 * The page. Every outcome goes to the app as one JSON message through
 * `window.ReactNativeWebView.postMessage`:
 * - `{ type: 'token', token }`: the challenge passed.
 * - `{ type: 'interactive' }` / `{ type: 'interactive-done' }`: Cloudflare
 *   wants (or no longer wants) the person to tick the box, so the app shows it.
 * - `{ type: 'error', code }`: the challenge failed and won't retry: the
 *   widget's error code, `expired`, `timeout`, `unsupported`, `script` or
 *   `render`.
 * Opened in a browser, outside the app, it does nothing visible.
 */
function renderDeviceCheckPage(siteKey) {
  if (!siteKey) throw new Error('[device-check] no site key');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<meta name="robots" content="noindex">
<title>Solid device check</title>
<style>
html, body { margin: 0; height: 100%; background: transparent; }
body { display: flex; align-items: center; justify-content: center; }
</style>
<script>
(function () {
  var SITE_KEY = ${scriptString(siteKey)};
  var settled = false;
  function send(message) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify(message));
    }
  }
  function fail(code) {
    if (settled) return;
    settled = true;
    send({ type: 'error', code: String(code) });
  }
  window.onTurnstileFail = fail;
  window.onTurnstileLoad = function () {
    try {
      window.turnstile.render('#challenge', {
        sitekey: SITE_KEY,
        appearance: 'interaction-only',
        retry: 'never',
        'refresh-expired': 'never',
        callback: function (token) {
          if (settled) return;
          settled = true;
          send({ type: 'token', token: token });
        },
        'error-callback': function (code) {
          fail(code);
          return true;
        },
        'expired-callback': function () { fail('expired'); },
        'timeout-callback': function () { fail('timeout'); },
        'unsupported-callback': function () { fail('unsupported'); },
        'before-interactive-callback': function () { send({ type: 'interactive' }); },
        'after-interactive-callback': function () { send({ type: 'interactive-done' }); }
      });
    } catch (error) {
      fail('render');
    }
  };
})();
</script>
<script src="${TURNSTILE_SCRIPT}" async defer onerror="onTurnstileFail('script')"></script>
</head>
<body>
<div id="challenge"></div>
</body>
</html>
`;
}

module.exports = { renderDeviceCheckPage };

if (require.main === module) {
  const siteKey = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;
  const dist = process.argv[2] ?? 'dist';
  if (!siteKey) {
    // Without a key the web app runs no Turnstile either; the apps then go
    // without the fallback, as before.
    console.warn('[device-check] EXPO_PUBLIC_TURNSTILE_SITE_KEY not set, page skipped');
    process.exit(0);
  }
  if (!existsSync(dist)) {
    console.error(`[device-check] ${dist} not found; run after expo export`);
    process.exit(1);
  }
  const file = path.join(dist, 'device-check.html');
  writeFileSync(file, renderDeviceCheckPage(siteKey));
  console.log(`[device-check] wrote ${file}`);
}
