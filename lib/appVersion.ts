import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';

/**
 * The oldest native app version allowed to run, set by an admin in the portal
 * (Config → General → Minimum app version) and read here at launch. Below it,
 * `StoreUpdateGate` shows only "Update Solid": for builds an over-the-air
 * update can no longer reach, because their runtime is older than the one a
 * fix shipped on.
 *
 * Never blocks on doubt: no minimum, an unreadable version, or a failed read
 * all let the app run.
 */

export type NativePlatform = 'ios' | 'android';

const MINIMUM_READ_TIMEOUT_MS = 8_000;

/** `[major, minor, patch]` of a store version like `2.2.2`, or null for anything else. */
export const parseAppVersion = (version: string | null | undefined): number[] | null => {
  const match = /^\s*(\d+)\.(\d+)\.(\d+)\s*$/.exec(version ?? '');
  return match ? match.slice(1).map(Number) : null;
};

/** Whether `installed` is older than `minimum`. False when either isn't a version. */
export const isBelowMinimum = (
  installed: string | null | undefined,
  minimum: string | null | undefined,
): boolean => {
  const have = parseAppVersion(installed);
  const need = parseAppVersion(minimum);
  if (!have || !need) return false;
  for (let i = 0; i < 3; i++) {
    if (have[i] !== need[i]) return have[i] < need[i];
  }
  return false;
};

/** A read of the minimum: `minimum` is null when none is set. */
export type MinimumAppVersionRead = { ok: true; minimum: string | null } | { ok: false };

/**
 * The minimum for `platform` from the accounts API. `ok: false` when it can't
 * be read, so a caller can tell an outage from "no minimum". A stored value
 * that isn't a version counts as none. Public: signed-out users are gated too.
 */
export const fetchMinimumAppVersion = async (
  platform: NativePlatform,
): Promise<MinimumAppVersionRead> => {
  try {
    const body = await fetchWithTimeout(
      `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/app-config/app-version`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      MINIMUM_READ_TIMEOUT_MS,
      async response => {
        if (!response.ok) throw new Error(`Minimum app version read answered ${response.status}`);
        return (await response.json()) as { minimum?: Record<string, unknown> } | null;
      },
    );
    const minimum = body?.minimum?.[platform];
    return {
      ok: true,
      minimum: typeof minimum === 'string' && parseAppVersion(minimum) ? minimum.trim() : null,
    };
  } catch {
    return { ok: false };
  }
};
