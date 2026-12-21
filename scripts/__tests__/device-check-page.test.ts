import { renderDeviceCheckPage } from '@/scripts/device-check-page';

describe('renderDeviceCheckPage', () => {
  it('renders the Turnstile widget with the site key, posting results to the app', () => {
    const html = renderDeviceCheckPage('0x4AAAAAAA-site-key');

    expect(html).toContain('var SITE_KEY = "0x4AAAAAAA-site-key";');
    expect(html).toContain(
      'src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad"',
    );
    expect(html).toContain("appearance: 'interaction-only'");
    // Deferred, not async: the widget renders into #challenge, which an async
    // script can run before the parser has reached.
    expect(html).toMatch(/<script src="[^"]+" defer onerror=/);
    expect(html).not.toMatch(/<script[^>]+\basync\b/);
    expect(html).toContain('window.ReactNativeWebView.postMessage');
    expect(html).toContain('<meta name="robots" content="noindex">');
  });

  it('reports every way the challenge can end without a token', () => {
    const html = renderDeviceCheckPage('key');
    for (const code of ["'expired'", "'timeout'", "'unsupported'", "'render'", "'script'"]) {
      expect(html).toContain(code);
    }
    expect(html).toContain("'before-interactive-callback'");
    expect(html).toContain("'after-interactive-callback'");
  });

  it('keeps a hostile key inside its string', () => {
    const html = renderDeviceCheckPage('</script><script>alert(1)</script>');

    expect(html).not.toContain('</script><script>alert(1)');
    expect(html).toContain('"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"');
  });

  it('refuses to render without a site key', () => {
    expect(() => renderDeviceCheckPage('')).toThrow('no site key');
  });
});
