import {
  addressWithoutCredits,
  agentCodeFrom,
  connectorQueryFrom,
  firstParam,
  formatAgentCode,
  keepAiKeyReturn,
  readAiKeyReturn,
  withCredits,
} from '@/lib/aiAgentSignIn';

describe('formatAgentCode', () => {
  it.each([
    ['abcd', 'ABCD'],
    ['abcde', 'ABCD-E'],
    ['abcdefgh', 'ABCD-EFGH'],
    [' ab cd-ef gh ', 'ABCD-EFGH'],
    ['ABCD-EFGH-IJ', 'ABCD-EFGH'],
    ['ab-cd', 'ABCD'],
    ['https://app.solid.xyz/ai-api-3/connect?code=wxyz-1234', 'WXYZ-1234'],
    ['/ai-api-3/connect?x=1&code=WXYZ%2D1234#top', 'WXYZ-1234'],
    ['', ''],
  ])('writes %j as %j', (typed, code) => {
    expect(formatAgentCode(typed)).toBe(code);
  });
});

describe('firstParam', () => {
  it('takes one value from a link that repeats a parameter', () => {
    expect(firstParam(['abcd-efgh', 'zzzz'])).toBe('abcd-efgh');
    expect(firstParam('abcd')).toBe('abcd');
    expect(firstParam([])).toBeUndefined();
    expect(firstParam(null)).toBeUndefined();
    // What the code screen shows for `?code=x&code=y`, without throwing.
    expect(formatAgentCode(firstParam(['abcd', 'efgh']) ?? '')).toBe('ABCD');
  });
});

describe('agentCodeFrom', () => {
  it.each([
    ['ABCD-EFGH', 'ABCD-EFGH'],
    ['abcdefgh', 'ABCD-EFGH'],
    [['abcd-efgh', 'ZZZZ-ZZZZ'], 'ABCD-EFGH'],
    ['ABCD-EFG', null],
    ['', null],
    [undefined, null],
    [null, null],
  ])('reads %j as %j', (value, code) => {
    expect(agentCodeFrom(value)).toBe(code);
  });
});

it('passes the OAuth request on once per parameter, without what the page adds', () => {
  expect(
    connectorQueryFrom({
      client_id: 'abc',
      redirect_uri: 'https://chatgpt.com/connector/oauth/cb',
      state: ['first', 'second'],
      scope: undefined,
      credits: 'success',
    }),
  ).toEqual({
    client_id: 'abc',
    redirect_uri: 'https://chatgpt.com/connector/oauth/cb',
    state: 'first',
  });
});

it('adds and takes away Stripe’s answer, keeping the rest of the address', () => {
  expect(withCredits('/ai-api-3/connect?code=ABCD-EFGH', 'success')).toBe(
    '/ai-api-3/connect?code=ABCD-EFGH&credits=success',
  );
  expect(withCredits('/ai-api-3/connect?credits=cancelled', 'success')).toBe(
    '/ai-api-3/connect?credits=success',
  );
  expect(
    addressWithoutCredits('https://app.solid.xyz/ai-api-3/authorize?state=a%20b&credits=success'),
  ).toBe('/ai-api-3/authorize?state=a+b');
});

describe('the way back from Stripe', () => {
  const globals = globalThis as unknown as { window?: any };
  const previous = globals.window;
  let kept: Record<string, string>;
  beforeEach(() => {
    kept = {};
    globals.window = {
      sessionStorage: {
        setItem: (key: string, value: string) => void (kept[key] = value),
        getItem: (key: string) => kept[key] ?? null,
        removeItem: (key: string) => void delete kept[key],
      },
    };
  });
  afterEach(() => {
    globals.window = previous;
  });

  it('goes back to the agent page for an hour, then forgets it', () => {
    keepAiKeyReturn('/ai-api-3/connect?code=ABCD-EFGH', 1_000);
    expect(readAiKeyReturn(2_000)).toBe('/ai-api-3/connect?code=ABCD-EFGH');
    expect(readAiKeyReturn(1_000 + 60 * 60_000)).toBeNull();
    keepAiKeyReturn(null);
    expect(readAiKeyReturn(2_000)).toBeNull();
  });

  it('goes nowhere but the two agent pages', () => {
    for (const href of ['https://evil.example/ai-api-3/connect', '/ai-api-3/dashboard', '//x']) {
      keepAiKeyReturn(href, 1_000);
      expect(readAiKeyReturn(2_000)).toBeNull();
    }
    keepAiKeyReturn('/ai-api-3/authorize?client_id=a', 1_000);
    expect(readAiKeyReturn(2_000)).toBe('/ai-api-3/authorize?client_id=a');
  });

  it('takes nothing for an answer when storage is blocked or holds something else', () => {
    kept['solid-ai-key-return'] = '{"href":1}';
    expect(readAiKeyReturn()).toBeNull();
    kept['solid-ai-key-return'] = 'not json';
    expect(readAiKeyReturn()).toBeNull();
    globals.window = {};
    expect(() => keepAiKeyReturn('/ai-api-3/connect')).not.toThrow();
    expect(readAiKeyReturn()).toBeNull();
  });
});
