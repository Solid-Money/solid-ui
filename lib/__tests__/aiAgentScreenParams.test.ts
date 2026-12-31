import { screenParamsToTrack } from '@/lib/aiAgentSignIn';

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
