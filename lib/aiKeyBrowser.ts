import { useSyncExternalStore } from 'react';

/**
 * The key this browser holds for `/ai-api-3`, where there is no account to sign
 * in to: holding the key is being signed in. It opens only its own credits,
 * never a Solid account or Wallet.
 *
 * Kept in memory too, so the page still works in a browser that blocks storage,
 * until it is reloaded.
 */
const KEY = 'solid-ai-key';
/** What had been bought when the buyer left for Stripe, and what they left to buy. */
const TOP_UP = 'solid-ai-key-top-up';

let memory: string | null = null;
const listeners = new Set<() => void>();

const read = (name: string): string | null => {
  try {
    return window.localStorage.getItem(name);
  } catch {
    return null;
  }
};
/** Whether it was kept. */
const write = (name: string, value: string | null): boolean => {
  try {
    if (value === null) window.localStorage.removeItem(name);
    else window.localStorage.setItem(name, value);
    return true;
  } catch {
    // Blocked: memory has it.
    return false;
  }
};

export const getBrowserAiKey = (): string | null => read(KEY) ?? memory;

export const setBrowserAiKey = (secret: string | null): void => {
  memory = secret;
  write(KEY, secret);
  if (secret === null) write(TOP_UP, null);
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  // Another tab made, replaced or removed the key: what this one remembers goes
  // with it. The event has no key when everything was cleared.
  const follow = ({ key }: StorageEvent) => {
    if (key !== null && key !== KEY) return;
    memory = read(KEY);
    listener();
  };
  // Missing in the mobile apps, which open these pages only to leave them.
  window.addEventListener?.('storage', follow);
  return () => {
    listeners.delete(listener);
    window.removeEventListener?.('storage', follow);
  };
};

/** Undefined while the page is rendered ahead of time, where nobody's key is known. */
export const useBrowserAiKey = (): string | null | undefined =>
  useSyncExternalStore<string | null | undefined>(subscribe, getBrowserAiKey, () => undefined);

export interface AiKeyTopUp {
  /** Everything bought before this one. */
  purchasedUsd: number;
  amountUsd: number;
}

/**
 * Keep what the way back from Stripe needs. False when the browser won't: the
 * key itself would then be gone with the page.
 */
export const markAiKeyTopUp = (topUp: AiKeyTopUp): boolean =>
  write(TOP_UP, JSON.stringify(topUp)) && read(TOP_UP) !== null && read(KEY) !== null;

export const readAiKeyTopUp = (): AiKeyTopUp | null => {
  try {
    const kept = JSON.parse(read(TOP_UP) ?? 'null') as AiKeyTopUp | null;
    return Number.isFinite(kept?.purchasedUsd) && Number.isFinite(kept?.amountUsd) ? kept : null;
  } catch {
    return null;
  }
};

export const forgetAiKeyTopUp = (): void => void write(TOP_UP, null);
