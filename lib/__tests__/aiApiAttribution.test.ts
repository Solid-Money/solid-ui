import { Platform } from 'react-native';

import { aiApiAdSource, campaignForAiKey } from '@/lib/aiApiAttribution';

const os = Platform.OS;
const win = globalThis as unknown as { window?: { localStorage: Partial<Storage> } };
const original = win.window;
const source = {
  googleAdsCampaignId: '24672400208',
  googleAdsAdGroupId: '203132406717',
  googleAdsCreativeId: '836001299693',
};

beforeEach(() => {
  const store = new Map<string, string>();
  win.window = {
    localStorage: {
      getItem: key => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value);
      },
      removeItem: key => {
        store.delete(key);
      },
    },
  };
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
});

afterEach(() => {
  jest.restoreAllMocks();
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  win.window = original;
});

it('keeps only numeric campaign fields from the tested Ads URL, despite duplicate UTMs', () => {
  const url =
    'https://app.solid.xyz/ai?utm_campaign=solid_ai_paid&solid_ai_campaign=24672400208&solid_ai_adgroup=203132406717&solid_ai_ad=836001299693&utm_campaign=&gclid=ignored&email=ignore';
  expect(aiApiAdSource(url)).toEqual(source);
  expect(aiApiAdSource(url.replace('/ai?', '/ai3?'))).toEqual(source);
  expect(aiApiAdSource(url.replace('/ai?', '/ai4?'))).toEqual(source);
  expect(aiApiAdSource(url.replace('/ai?', '/rewards/ai-api?'))).toEqual(source);
  expect(aiApiAdSource(url.replace('/ai?', '/signup?'))).toBeUndefined();
  expect(aiApiAdSource(url.replace('24672400208', 'someone@example.com'))).toBeUndefined();
  expect(aiApiAdSource(url.replace('24672400208', '1'.repeat(21)))).toBeUndefined();
  expect(aiApiAdSource('https://app.solid.xyz/ai')).toBeUndefined();
});

it('binds an anonymous click at signup, survives retries, and clears on account switch', () => {
  expect(campaignForAiKey(undefined, source)).toBeUndefined();
  expect(campaignForAiKey('alice')).toEqual(source);
  expect(campaignForAiKey('alice')).toEqual(source);
  expect(campaignForAiKey('bob')).toBeUndefined();
  expect(campaignForAiKey('alice')).toBeUndefined();
});

it('keeps an anonymous visit bound to one account if storage is read-only', () => {
  campaignForAiKey(undefined, source);
  win.window!.localStorage.setItem = () => {
    throw new Error('Quota exceeded');
  };
  expect(campaignForAiKey('alice')).toEqual(source);
  expect(campaignForAiKey('bob')).toBeUndefined();
});

it('retries clearing a logged-out visit as soon as storage becomes writable', () => {
  const storage = win.window!.localStorage;
  const remove = storage.removeItem;
  campaignForAiKey('alice', source);
  storage.removeItem = () => {
    throw new Error('Read only');
  };
  campaignForAiKey();
  storage.removeItem = remove;
  expect(campaignForAiKey('bob')).toBeUndefined();
  expect(storage.getItem!('solid.ai.googleAds')).toBeNull();
  expect(campaignForAiKey('alice')).toBeUndefined();
});

it('uses the latest ad, stops on logout, and expires after 90 days', () => {
  const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
  campaignForAiKey('a', source);
  campaignForAiKey('a', { googleAdsCampaignId: '7' });
  expect(campaignForAiKey('a')?.googleAdsCampaignId).toBe('7');
  campaignForAiKey();
  expect(campaignForAiKey('a')).toBeUndefined();
  campaignForAiKey('a', source);
  now.mockReturnValue(1000 + 90 * 86400000);
  expect(campaignForAiKey('a')).toBeUndefined();
});
