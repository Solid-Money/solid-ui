import { Platform } from 'react-native';

import {
  pushApiKeyCreated,
  pushApiKeyFirstRequest,
  pushGetApiKeyClick,
  pushSignUp,
} from '@/lib/gtm';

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

it('deduplicates a poll and a later dashboard read and skips historical keys', () => {
  pushApiKeyCreated('new-id', 'ada@example.com');
  pushApiKeyFirstRequest('old-id');
  pushApiKeyFirstRequest('new-id');
  pushApiKeyFirstRequest('new-id');
  expect(win.window!.dataLayer?.slice(1)).toEqual([
    { event: 'api_key_first_request', key_id: 'new-id' },
  ]);
});

it('recovers pending conversions after a reload without storing the email or key secret', () => {
  const values = new Map<string, string>();
  Object.assign(win.window!, {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
  pushApiKeyCreated('later', 'ada@example.com');
  expect([...values.values()].join()).not.toContain('ada');
  win.window!.dataLayer = [];
  jest.isolateModules(() => {
    const { Platform: freshPlatform } =
      jest.requireActual<typeof import('react-native')>('react-native');
    Object.defineProperty(freshPlatform, 'OS', { value: 'web', configurable: true });
    const gtm = jest.requireActual<typeof import('@/lib/gtm')>('@/lib/gtm');
    gtm.pushApiKeyFirstRequest('later');
  });
  expect(win.window!.dataLayer).toEqual([{ event: 'api_key_first_request', key_id: 'later' }]);
  expect(values.size).toBe(0);
});

it('keeps first-use events once per key when storage rejects writes and removals', () => {
  const values = new Map<string, string>();
  const fail = () => {
    throw new Error('Read only');
  };
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: fail,
  };
  Object.assign(win.window!, { localStorage: storage });
  pushApiKeyCreated('saved');
  storage.setItem = fail;
  pushApiKeyCreated('unsaved');
  for (const id of ['saved', 'unsaved', 'saved', 'unsaved']) pushApiKeyFirstRequest(id);
  expect(win.window!.dataLayer?.slice(2)).toEqual([
    { event: 'api_key_first_request', key_id: 'saved' },
    { event: 'api_key_first_request', key_id: 'unsaved' },
  ]);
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

it('ignores an expired first-use marker', () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
  try {
    pushApiKeyCreated('expired');
    now.mockReturnValue(1000 + 90 * 86400000);
    pushApiKeyFirstRequest('expired');
    expect(win.window!.dataLayer).toEqual([{ event: 'api_key_created', key_id: 'expired' }]);
  } finally {
    now.mockRestore();
  }
});

it('pushes nothing outside production', () => {
  mockConfig.isProduction = false;

  pushApiKeyCreated('key-1', 'ada@example.com');
  pushApiKeyFirstRequest('key-1');
  pushSignUp();
  pushGetApiKeyClick();

  expect(win.window!.dataLayer).toBeUndefined();
});

it('pushes nothing on native', () => {
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });

  pushSignUp();

  expect(win.window!.dataLayer).toBeUndefined();
});
