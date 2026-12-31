import { fetchAntseedRanking } from '@/components/AiApi/useAntseedPopularModels';
import { loadPublicPricing } from '@/lib/api/ai-api';
import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';
import { currentCatalog, MAX_CATALOG_AGE_MS } from '@/web/ai-landing/savings/prices';

import type { Snapshot } from './snapshot';

const prefix = 'ai4-prices-v2:' + EXPO_PUBLIC_FLASH_API_BASE_URL;
const activeKey = prefix + ':active';
const withdrawnKey = prefix + ':withdrawn';
const minute = 60_000;

export async function fetchSnapshot(previous?: Snapshot): Promise<Snapshot> {
  // The only outbound requests are anonymous. The offer and credentials stay
  // browser-only. Ranking is optional and can never supply or override rates.
  const [read, ranking] = await Promise.all([
    loadPublicPricing(AbortSignal.timeout(12_000)).then(pricing => ({
      pricing,
      checkedAt: Date.now(),
    })),
    fetchAntseedRanking(AbortSignal.timeout(2500)).catch(() => previous?.ranking ?? []),
  ]);
  return { ...read, ranking };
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

// The public service stamps its pricing read before doing any asynchronous work.
// Ranking latency and the order of completion on different servers are irrelevant.
function version({ pricing, checkedAt }: Snapshot) {
  const stamp = Date.parse(pricing.updatedAt ?? '');
  return Number.isFinite(stamp) ? stamp : checkedAt;
}

function isActive({ pricing }: Snapshot) {
  return (
    pricing.available &&
    pricing.models.length > 0 &&
    Number.isFinite(Date.parse(pricing.updatedAt ?? ''))
  );
}

function newest(...values: (Snapshot | null | undefined)[]) {
  let latest: Snapshot | undefined;
  for (const value of values) {
    if (!value) continue;
    if (!latest || version(value) > version(latest)) latest = value;
    else if (version(value) === version(latest)) {
      // Never revive a withdrawn catalog on an ambiguous timestamp.
      if (isActive(value) !== isActive(latest)) latest = isActive(value) ? latest : value;
      else if (value.checkedAt > latest.checkedAt) latest = value;
    }
  }
  return latest;
}

async function read(cache: Cache, key: string) {
  return (await cache.get(key)) as Snapshot | null;
}

// Runtime Cache has no compare-and-set. Keep withdrawals independently, so even
// an in-flight write on another instance cannot overwrite the withdrawal. Both
// records expire only after any earlier rates are no longer eligible for display.
export async function publishSnapshot(cache: Cache, next: Snapshot) {
  const key = isActive(next) ? activeKey : withdrawnKey;
  const saved = await read(cache, key);
  if (newest(saved, next) === next) {
    await cache.set(key, next, { ttl: MAX_CATALOG_AGE_MS / 1000 });
  }
}

// Share refreshes between concurrent requests on the same function instance.
let refreshing: Promise<void> | undefined;

export async function pageSnapshot(
  cache: Cache,
  seed: Snapshot | undefined,
  waitUntil: (task: Promise<void>) => void,
) {
  const records = await Promise.all([
    read(cache, activeKey).catch(() => null),
    read(cache, withdrawnKey).catch(() => null),
  ]);
  const latest = newest(seed, ...records);
  if (!latest || Date.now() - latest.checkedAt >= minute) {
    refreshing ??= fetchSnapshot(latest)
      .then(next => publishSnapshot(cache, next))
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
