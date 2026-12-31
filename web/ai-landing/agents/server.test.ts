import { fetchAntseedRanking } from '@/components/AiApi/useAntseedPopularModels';
import { loadPublicPricing } from '@/lib/api/ai-api';
import { MAX_CATALOG_AGE_MS } from '@/web/ai-landing/savings/prices';

import { fetchSnapshot, pageSnapshot, priceCacheControl, publishSnapshot } from './server';
import { priceClient, type Snapshot } from './snapshot';

jest.mock('@/components/AiApi/useAntseedPopularModels', () => ({ fetchAntseedRanking: jest.fn() }));
jest.mock('@/lib/api/ai-api', () => ({ loadPublicPricing: jest.fn() }));
jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://public.example' }));

const now = Date.parse('2026-12-30T12:00:00Z');
const seed: Snapshot = {
  checkedAt: now,
  ranking: [{ model: 'glm-5', display: 'GLM 5' }],
  pricing: {
    updatedAt: new Date(now).toISOString(),
    available: true,
    baseUrl: null,
    cashbackTiers: [],
    cashbackSettlementDays: 0,
    models: [
      {
        id: 'glm-5',
        name: 'GLM 5',
        provider: null,
        logoUrl: null,
        inputUsdPerMTok: 1,
        outputUsdPerMTok: 2,
        officialInputUsdPerMTok: null,
        officialOutputUsdPerMTok: null,
      },
    ],
  },
};
const cache = { get: jest.fn(), set: jest.fn() };
const waitUntil = jest.fn();
beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(Date, 'now').mockReturnValue(now);
  jest.mocked(fetchAntseedRanking).mockResolvedValue(seed.ranking);
  cache.get.mockResolvedValue(null);
});
afterEach(() => jest.restoreAllMocks());

it('renders the build prices on the first visit and immediately revalidates in the browser', async () => {
  const snapshot = await pageSnapshot(cache, seed, waitUntil);
  const client = priceClient(snapshot);
  expect(client.getQueryData(['ai-api-public-pricing'])).toEqual(seed.pricing);
  expect(client.getQueryState(['ai-api-public-pricing'])?.dataUpdatedAt).toBe(0);
  expect(client.getQueryData(['antseed-model-popularity'])).toEqual(seed.ranking);
  expect(client.getQueryData(['ai-key-offer'])).toBeUndefined();
  expect(waitUntil).not.toHaveBeenCalled();
  client.clear();
});

it('returns rates immediately and shares a background refresh across simultaneous requests', async () => {
  const old = { ...seed, checkedAt: now - 60_001 };
  let finish!: (value: Snapshot['pricing']) => void;
  jest.mocked(loadPublicPricing).mockReturnValue(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  jest.mocked(fetchAntseedRanking).mockRejectedValue(new Error('offline'));
  const read = () => pageSnapshot(cache, old, waitUntil);
  expect(await Promise.all([read(), read()])).toEqual([old, old]);
  expect(loadPublicPricing).toHaveBeenCalledTimes(1);
  expect(cache.set).not.toHaveBeenCalled();
  finish(seed.pricing);
  await waitUntil.mock.calls[0][0];
  expect(cache.set).toHaveBeenCalledWith(expect.any(String), seed, { ttl: 86400 });
});

it('uses a newer snapshot, including withdrawn prices, ahead of the build', async () => {
  const read = () => pageSnapshot(cache, seed, waitUntil);
  const saved = { ...seed, checkedAt: now + 1 };
  cache.get.mockResolvedValueOnce(saved);
  expect(await read()).toBe(saved);
  for (const change of [{ available: false }, { models: [] }, { updatedAt: 'not a date' }]) {
    cache.get.mockResolvedValueOnce({ ...saved, pricing: { ...seed.pricing, ...change } });
    expect(await read()).toBeUndefined();
  }
});

it('never seeds an expired catalog and never overwrites good prices on network error', async () => {
  const expired = {
    ...seed,
    pricing: { ...seed.pricing, updatedAt: new Date(now - MAX_CATALOG_AGE_MS - 1).toISOString() },
  };
  expect(priceClient(expired).getQueryData(['ai-api-public-pricing'])).toBeUndefined();
  expect(await pageSnapshot(cache, expired, waitUntil)).toBeUndefined();
  cache.get.mockRejectedValue(new Error('cache unavailable'));
  const old = { ...seed, checkedAt: now - 61_000 };
  jest.mocked(loadPublicPricing).mockRejectedValue(new Error('offline'));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  expect(await pageSnapshot(cache, old, waitUntil)).toBe(old);
  await waitUntil.mock.calls[0][0];
  expect(cache.set).not.toHaveBeenCalled();
});

it('keeps both CDN windows inside the remaining catalog lifetime', () => {
  const expires = now + MAX_CATALOG_AGE_MS;
  expect(priceCacheControl(seed)).toBe('public, s-maxage=30, stale-while-revalidate=30');
  expect(priceCacheControl(seed, expires - 42_750)).toBe(
    'public, s-maxage=30, stale-while-revalidate=12',
  );
  expect(priceCacheControl(seed, expires - 1_000)).toBe('public, s-maxage=1');
  expect(priceCacheControl(seed, expires - 999)).toBe('no-store');
  expect(priceCacheControl(seed, expires + 1)).toBe('no-store');
  expect(priceCacheControl(undefined)).toBe('no-store');
});

it('timestamps prices independently of a slow ranking response', async () => {
  jest.mocked(loadPublicPricing).mockResolvedValue(seed.pricing);
  let finish!: (rows: Snapshot['ranking']) => void;
  jest.mocked(fetchAntseedRanking).mockReturnValue(
    new Promise(resolve => {
      finish = resolve;
    }),
  );
  const snapshot = fetchSnapshot();
  await Promise.resolve();
  jest.mocked(Date.now).mockReturnValue(now + 2000);
  finish(seed.ranking);
  expect(await snapshot).toEqual(seed);
});

it.each([true, false])(
  'keeps the later pricing read when an earlier cache write finishes last (initially active: %s)',
  async initiallyActive => {
    const records = new Map<string, Snapshot>();
    let resume!: () => void;
    const paused = new Promise<void>(resolve => {
      resume = resolve;
    });
    let started!: () => void;
    const writing = new Promise<void>(resolve => {
      started = resolve;
    });
    const older = {
      ...seed,
      checkedAt: now + 5000,
      pricing: { ...seed.pricing, available: initiallyActive },
    };
    const newer = {
      ...seed,
      checkedAt: now + 2000,
      pricing: {
        ...seed.pricing,
        available: !initiallyActive,
        updatedAt: new Date(now + 1000).toISOString(),
      },
    };
    cache.get.mockImplementation(async (key: string) => records.get(key));
    cache.set.mockImplementation(async (key: string, value: Snapshot) => {
      if (value === older) {
        started();
        await paused;
      }
      records.set(key, value);
    });
    const first = publishSnapshot(cache, older);
    await writing;
    await publishSnapshot(cache, newer);
    resume();
    await first;
    expect(await pageSnapshot(cache, seed, waitUntil)).toBe(initiallyActive ? undefined : newer);
  },
);

it('does not republish older active prices after newer rates have arrived', async () => {
  cache.get.mockResolvedValue({
    ...seed,
    pricing: { ...seed.pricing, updatedAt: new Date(now + 1000).toISOString() },
  });
  await publishSnapshot(cache, { ...seed, checkedAt: now + 5000 });
  expect(cache.set).not.toHaveBeenCalled();
});
