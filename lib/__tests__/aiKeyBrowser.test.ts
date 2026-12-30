import {
  getBrowserAiKey,
  markAiKeyDeposit,
  markAiKeyTopUp,
  readAiKeyDepositWatch,
  readAiKeyTopUp,
  setBrowserAiKey,
  watchAiKeyDeposits,
} from '@/lib/aiKeyBrowser';

const globals = globalThis as unknown as { window?: any };
const previous = globals.window;
let kept: Record<string, string>;

beforeEach(() => {
  kept = {};
  globals.window = {
    localStorage: {
      setItem: (key: string, value: string) => void (kept[key] = value),
      getItem: (key: string) => kept[key] ?? null,
      removeItem: (key: string) => void delete kept[key],
    },
  };
  setBrowserAiKey('sk_solid_ai_1');
});
afterEach(() => {
  setBrowserAiKey(null);
  globals.window = previous;
});

it('forgets what was being paid for along with the key it was for', () => {
  markAiKeyTopUp({ purchasedUsd: 0, amountUsd: 10 });
  watchAiKeyDeposits();
  setBrowserAiKey('sk_solid_ai_1');
  expect(readAiKeyTopUp()).toEqual({ purchasedUsd: 0, amountUsd: 10 });
  expect(readAiKeyDepositWatch()).not.toBeNull();

  setBrowserAiKey('sk_solid_ai_2');
  expect(readAiKeyTopUp()).toBeNull();
  expect(readAiKeyDepositWatch()).toBeNull();
  expect(getBrowserAiKey()).toBe('sk_solid_ai_2');
});

it('counts and closes each payment once', () => {
  expect(markAiKeyDeposit('counted', 'a')).toBe(false);
  watchAiKeyDeposits(['old']);
  expect(markAiKeyDeposit('counted', 'a')).toBe(true);
  expect(markAiKeyDeposit('counted', 'a')).toBe(false);
  expect(markAiKeyDeposit('seen', 'old')).toBe(false);
  expect(readAiKeyDepositWatch()).toMatchObject({ seen: ['old'], counted: ['a'] });
});

it('remembers both when another payment is awaited', () => {
  watchAiKeyDeposits(['old'], 1_000);
  markAiKeyDeposit('counted', 'a');
  watchAiKeyDeposits(['a']);
  const watch = readAiKeyDepositWatch();
  expect(watch).toMatchObject({ seen: ['old', 'a'], counted: ['a'] });
  expect(watch!.since).toBeGreaterThan(1_000);
});
