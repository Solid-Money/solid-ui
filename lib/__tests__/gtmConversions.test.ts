import { Platform } from 'react-native';

import { pushApiKeyCreated, pushGetApiKeyClick, pushSignUp } from '@/lib/gtm';

const mockConfig = { isProduction: true };
jest.mock('@/lib/config', () => ({
  get isProduction() {
    return mockConfig.isProduction;
  },
}));

const originalOS = Platform.OS;
const win = globalThis as unknown as { window?: { dataLayer?: any[] } };
const originalWindow = win.window;

beforeEach(() => {
  mockConfig.isProduction = true;
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  win.window = {};
});

afterAll(() => {
  Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
  win.window = originalWindow;
});

it('pushes api_key_created with the key id and email, creating the dataLayer if needed', () => {
  pushApiKeyCreated('key-1', 'ada@example.com');

  expect(win.window!.dataLayer).toEqual([
    { event: 'api_key_created', key_id: 'key-1', user_email: 'ada@example.com' },
  ]);
});

it('leaves user_email out when the account has no email', () => {
  pushApiKeyCreated('key-1');

  expect(win.window!.dataLayer).toEqual([{ event: 'api_key_created', key_id: 'key-1' }]);
});

it('pushes sign_up with nothing else', () => {
  win.window!.dataLayer = [{ event: 'gtm.js' }];

  pushSignUp();

  expect(win.window!.dataLayer).toEqual([{ event: 'gtm.js' }, { event: 'sign_up' }]);
});

it('pushes get_api_key_click with nothing else', () => {
  pushGetApiKeyClick();

  expect(win.window!.dataLayer).toEqual([{ event: 'get_api_key_click' }]);
});

it('pushes nothing outside production', () => {
  mockConfig.isProduction = false;

  pushApiKeyCreated('key-1', 'ada@example.com');
  pushSignUp();
  pushGetApiKeyClick();

  expect(win.window!.dataLayer).toBeUndefined();
});

it('pushes nothing on native', () => {
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });

  pushSignUp();

  expect(win.window!.dataLayer).toBeUndefined();
});
