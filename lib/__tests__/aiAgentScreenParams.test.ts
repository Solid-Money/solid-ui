import { screenParamsToTrack, withoutAgentSecrets } from '@/lib/aiAgentSignIn';

describe('screenParamsToTrack', () => {
  it('keeps the agent sign-in code out of the connect page’s view', () => {
    expect(
      screenParamsToTrack('/ai-api-3/connect', { code: 'ABCD-EFGH', credits: 'success' }),
    ).toEqual({ credits: 'success' });
  });

  it('sends none of the OAuth request with the consent page’s view', () => {
    expect(
      screenParamsToTrack('/ai-api-3/authorize', {
        client_id: 'c',
        state: 's',
        code_challenge: 'x',
      }),
    ).toEqual({});
  });

  it('leaves every other page’s parameters as they are', () => {
    expect(screenParamsToTrack('/invite/abc', { code: 'abc', utm_source: 'x' })).toEqual({
      code: 'abc',
      utm_source: 'x',
    });
  });
});

it('names the pages as the app routes them', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { path } = require('@/constants/path');
  expect(screenParamsToTrack(String(path.AI_KEY_CONNECT), { code: 'x' })).toEqual({});
  expect(screenParamsToTrack(String(path.AI_KEY_AUTHORIZE), { state: 's' })).toEqual({});
});

describe('withoutAgentSecrets', () => {
  it('takes the sign-in code out of a connect link, keeping the rest', () => {
    expect(
      withoutAgentSecrets('https://app.solid.xyz/ai-api-3/connect?code=ABCD-EFGH&utm_source=x'),
    ).toBe('https://app.solid.xyz/ai-api-3/connect?utm_source=x');
    expect(withoutAgentSecrets('solid://ai-api-3/connect?code=ABCD-EFGH')).toBe(
      'solid://ai-api-3/connect',
    );
  });

  it('takes the whole OAuth request out of a consent link', () => {
    expect(
      withoutAgentSecrets(
        'https://app.solid.xyz/ai-api-3/authorize?client_id=c&state=s&code_challenge=x#top',
      ),
    ).toBe('https://app.solid.xyz/ai-api-3/authorize#top');
  });

  it('reads a path with repeated slashes as the router does', () => {
    expect(withoutAgentSecrets('https://app.solid.xyz/ai-api-3//connect/?code=ABCD-EFGH')).toBe(
      'https://app.solid.xyz/ai-api-3//connect/',
    );
    expect(withoutAgentSecrets('https://app.solid.xyz//ai-api-3/authorize?state=s')).toBe(
      'https://app.solid.xyz//ai-api-3/authorize',
    );
    expect(screenParamsToTrack('/ai-api-3//connect/', { code: 'X', utm_source: 'a' })).toEqual({
      utm_source: 'a',
    });
  });

  it('leaves every other link as it is', () => {
    const invite = 'https://app.solid.xyz/invite/abc?code=abc&utm_source=x';
    expect(withoutAgentSecrets(invite)).toBe(invite);
    expect(withoutAgentSecrets('not a url')).toBe('not a url');
  });
});
