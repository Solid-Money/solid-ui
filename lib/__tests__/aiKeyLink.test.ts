import {
  captureAiKeyLinkFromAddressBar,
  forgetAiKeyLinkToken,
  forgetAiLoginToken,
  getAiKeyLinkToken,
  getAiLoginToken,
  subscribeAiKeyLinkToken,
} from '@/lib/aiKeyLink';

const globals = globalThis as unknown as { window?: any };
const previousWindow = globals.window;
const TOKEN = 'a_-'.repeat(14) + 'b';

const open = (pathname: string, hash: string) => {
  const replaceState = jest.fn();
  const handlers: Record<string, () => void> = {};
  globals.window = {
    location: { pathname, search: '', hash },
    history: { state: null, replaceState },
    addEventListener: (name: string, handler: () => void) => (handlers[name] = handler),
  };
  captureAiKeyLinkFromAddressBar();
  return { replaceState, handlers };
};

afterEach(() => {
  forgetAiKeyLinkToken();
  forgetAiLoginToken();
  globals.window = previousWindow;
});

it.each(['/ai-api-2', '/ai-api-3', '/ai-key'])('keeps the token and clears it from %s', page => {
  const { replaceState } = open(page, `#replace=${TOKEN}`);
  expect(getAiKeyLinkToken()).toBe(TOKEN);
  expect(replaceState).toHaveBeenCalledWith(null, '', page);
});

it('takes a log-in token on the account page only', () => {
  const { replaceState } = open('/ai-api-3/account', `#login=${TOKEN}`);
  expect(getAiLoginToken()).toBe(TOKEN);
  expect(getAiKeyLinkToken()).toBeNull();
  expect(replaceState).toHaveBeenCalledWith(null, '', '/ai-api-3/account');
  forgetAiLoginToken();

  expect(open('/ai-api-3', `#login=${TOKEN}`).replaceState).not.toHaveBeenCalled();
  expect(open('/ai-api-3/account', `#replace=${TOKEN}`).replaceState).not.toHaveBeenCalled();
  expect(getAiLoginToken()).toBeNull();
});

it('clears a link that was cut short without using it', () => {
  const { replaceState } = open('/ai-key', '#replace=abc');
  expect(getAiKeyLinkToken()).toBeNull();
  expect(replaceState).toHaveBeenCalled();
});

it('leaves other pages and fragments alone', () => {
  expect(open('/ai', `#replace=${TOKEN}`).replaceState).not.toHaveBeenCalled();
  expect(open('/ai-key', '#pricing').replaceState).not.toHaveBeenCalled();
  expect(getAiKeyLinkToken()).toBeNull();
});

it('takes a link pasted over the open page, and tells the page', () => {
  const { handlers } = open('/ai-key', '');
  const listener = jest.fn();
  const stop = subscribeAiKeyLinkToken(listener);
  globals.window.location.hash = `#replace=${TOKEN}`;
  handlers.hashchange();
  expect(getAiKeyLinkToken()).toBe(TOKEN);
  expect(listener).toHaveBeenCalledTimes(1);
  stop();
});
