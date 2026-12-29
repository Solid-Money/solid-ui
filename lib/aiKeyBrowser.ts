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
/** What had been bought when the buyer left for Stripe. */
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
const write = (name: string, value: string | null): void => {
  try {
    if (value === null) window.localStorage.removeItem(name);
    else window.localStorage.setItem(name, value);
  } catch {
    // Blocked: memory has it.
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
  // Another tab made, replaced or removed the key.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
};

/** Undefined while the page is rendered ahead of time, where nobody's key is known. */
export const useBrowserAiKey = (): string | null | undefined =>
  useSyncExternalStore<string | null | undefined>(subscribe, getBrowserAiKey, () => undefined);

export const markAiKeyTopUp = (purchasedUsd: number): void => write(TOP_UP, String(purchasedUsd));

export const readAiKeyTopUp = (): number | null => {
  const value = read(TOP_UP);
  return value === null || !Number.isFinite(Number(value)) ? null : Number(value);
};

export const forgetAiKeyTopUp = (): void => write(TOP_UP, null);
