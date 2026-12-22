import { isClaimUnresolved, useGiftStore } from '@/store/useGiftStore';

jest.mock('@/lib/mmvkStorage', () => ({
  __esModule: true,
  default: () => ({ getItem: () => null, setItem: jest.fn(), removeItem: jest.fn() }),
}));

const HOUR = 60 * 60 * 1000;

it('holds on to a gift while our own claim of it is unanswered, for a day', () => {
  const now = Date.now();
  const gift = { index: 285, key: '0xkey' };
  const claimed = { ...gift, claimUserOpHash: '0xhash' as const, claimSentAt: now };

  expect(isClaimUnresolved(null)).toBe(false);
  expect(isClaimUnresolved(gift, now)).toBe(false);
  expect(isClaimUnresolved(claimed, now + HOUR)).toBe(true);
  expect(isClaimUnresolved(claimed, now + 25 * HOUR)).toBe(false);
});

it('only touches the waiting gift it was asked about', () => {
  const store = useGiftStore.getState();
  store.setWaiting({ index: 285, key: '0xkey' });
  store.patchWaiting(286, { claimSentAt: 1 });
  store.clearWaiting(286);
  expect(useGiftStore.getState().waiting).toEqual({ index: 285, key: '0xkey' });
  store.clearWaiting(285);
  expect(useGiftStore.getState().waiting).toBeNull();
});
