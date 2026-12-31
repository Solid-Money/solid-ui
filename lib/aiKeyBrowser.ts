import { useMemo, useSyncExternalStore } from 'react';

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
/** Since when to look out for a payment sent to the account's own address. */
const DEPOSITS = 'solid-ai-key-deposits';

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
  // What was being paid for was for the other key.
  if (secret !== getBrowserAiKey()) {
    write(TOP_UP, null);
    keepDeposits(null);
  }
  memory = secret;
  write(KEY, secret);
  listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  // Another tab made, replaced or removed the key: what this one remembers goes
  // with it. The event has no key when everything was cleared.
  const follow = ({ key }: StorageEvent) => {
    if (key === null || key === KEY) memory = read(KEY);
    else if (key !== DEPOSITS) return;
    if (key === null || key === DEPOSITS) depositsText = read(DEPOSITS);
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
  /** Every bonus given before this one. Absent when the backend gives none. */
  bonusUsd?: number;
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

export interface AiKeyDepositWatch {
  since: number;
  /** Payments not to show: closed by the user, or from before this one. */
  seen: string[];
  /** Payments already counted in our analytics. */
  counted: string[];
}
const REMEMBERED = 30;

let depositsText: string | null | undefined;
function keepDeposits(watch: AiKeyDepositWatch | null) {
  depositsText = watch && JSON.stringify(watch);
  write(DEPOSITS, depositsText);
}
const getDepositsText = (): string | null => (depositsText ??= read(DEPOSITS));

const parseWatch = (text: string | null): AiKeyDepositWatch | null => {
  try {
    const kept = JSON.parse(text ?? 'null') as AiKeyDepositWatch | null;
    return kept &&
      Number.isFinite(kept.since) &&
      Array.isArray(kept.seen) &&
      Array.isArray(kept.counted)
      ? kept
      : null;
  } catch {
    return null;
  }
};

export const readAiKeyDepositWatch = (): AiKeyDepositWatch | null => parseWatch(getDepositsText());

/**
 * Look out for a payment to the account's own address from now on, on every
 * page of the workspace and after a reload: it lands minutes later, by when the
 * user may be anywhere. `done` are the ones that are over already.
 */
export const watchAiKeyDeposits = (
  done: string[] = [],
  /** Earlier, while a payment from before this one is still on its way. */
  since = Date.now(),
): void => {
  const watch = readAiKeyDepositWatch();
  keepDeposits({
    since,
    seen: [...new Set([...(watch?.seen ?? []), ...done])].slice(-REMEMBERED),
    counted: watch?.counted ?? [],
  });
  listeners.forEach(listener => listener());
};

/** Add a payment to one of the watch's lists. False when it was there already. */
export const markAiKeyDeposit = (list: 'seen' | 'counted', id: string): boolean => {
  const watch = readAiKeyDepositWatch();
  if (!watch || watch[list].includes(id)) return false;
  keepDeposits({ ...watch, [list]: [...watch[list], id].slice(-REMEMBERED) });
  listeners.forEach(listener => listener());
  return true;
};

export const useAiKeyDepositWatch = (): AiKeyDepositWatch | null => {
  const text = useSyncExternalStore(subscribe, getDepositsText, () => null);
  return useMemo(() => parseWatch(text), [text]);
};
