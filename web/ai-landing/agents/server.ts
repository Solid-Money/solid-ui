import { fetchAntseedRanking } from '@/components/AiApi/useAntseedPopularModels';
import { loadPublicPricing } from '@/lib/api/ai-api';
import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';
import { currentCatalog, MAX_CATALOG_AGE_MS } from '@/web/ai-landing/savings/prices';

import type { Snapshot } from './snapshot';

const key = 'ai4-prices-v1:' + EXPO_PUBLIC_FLASH_API_BASE_URL;
const minute = 60_000;

export async function fetchSnapshot(previous?: Snapshot): Promise<Snapshot> {
  // The only outbound requests are anonymous. The offer and credentials stay
  // browser-only. Ranking is optional and can never supply or override rates.
  const [pricing, ranking] = await Promise.all([
    loadPublicPricing(AbortSignal.timeout(12_000)),
    fetchAntseedRanking(AbortSignal.timeout(2500)).catch(() => previous?.ranking ?? []),
  ]);
  return { checkedAt: Date.now(), pricing, ranking };
}

// The CDN may serve HTML throughout both windows without consulting this function.
export function priceCacheControl(snapshot?: Snapshot, now = Date.now()) {
  const pricing = currentCatalog(snapshot?.pricing, now);
  if (!pricing?.updatedAt || !pricing.models.length) return 'no-store';
  const expires = Date.parse(pricing.updatedAt) + MAX_CATALOG_AGE_MS;
  const seconds = Math.floor((expires - now) / 1000);
  if (seconds < 1) return 'no-store';
  const fresh = Math.min(30, seconds);
  const stale = Math.min(30, seconds - fresh);
  return `public, s-maxage=${fresh}` + (stale ? `, stale-while-revalidate=${stale}` : '');
}

type Cache = {
  get: (key: string) => Promise<unknown>;
  set: (key: string, value: Snapshot, options: { ttl: number }) => Promise<void>;
};

// Share refreshes between concurrent requests on the same function instance.
let refreshing: Promise<void> | undefined;

export async function pageSnapshot(
  cache: Cache,
  seed: Snapshot | undefined,
  waitUntil: (task: Promise<void>) => void,
) {
  const saved = (await cache.get(key).catch(() => null)) as Snapshot | null;
  const latest = saved && (!seed || saved.checkedAt >= seed.checkedAt) ? saved : seed;
  if (!latest || Date.now() - latest.checkedAt >= minute) {
    refreshing ??= fetchSnapshot(latest)
      .then(next => cache.set(key, next, { ttl: MAX_CATALOG_AGE_MS / 1000 }))
      .catch(() => console.warn('[ai4] Could not refresh public rates'))
      .finally(() => {
        refreshing = undefined;
      });
    waitUntil(refreshing);
  }
  // A closed catalog supersedes an earlier active snapshot, even at deploy time.
  if (!latest || !currentCatalog(latest.pricing) || !latest.pricing.models.length) return;
  return latest;
}
