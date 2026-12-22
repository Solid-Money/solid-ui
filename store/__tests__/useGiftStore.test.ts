import {
  isClaimLookupOver,
  isClaimUnresolved,
  useGiftStore,
  waitingGift,
} from '@/store/useGiftStore';

jest.mock('@/lib/mmvkStorage', () => ({
  __esModule: true,
  default: () => ({ getItem: () => null, setItem: jest.fn(), removeItem: jest.fn() }),
}));

const HOUR = 60 * 60 * 1000;
const FIRST = { index: 285, key: '0xfirst' };
const SECOND = { index: 286, key: '0xsecond' };

beforeEach(() => useGiftStore.setState({ waiting: [] }));

it('holds on to a claim until its outcome is known, however old', () => {
  const now = Date.now();
  const claimed = { ...FIRST, claimUserOpHash: '0xhash' as const, claimSentAt: now };

  expect(isClaimUnresolved(undefined)).toBe(false);
  expect(isClaimUnresolved(FIRST)).toBe(false);
  expect(isClaimUnresolved(claimed)).toBe(true);
  // After a day, not finding it is an answer.
  expect(isClaimLookupOver(claimed, now + HOUR)).toBe(false);
  expect(isClaimLookupOver(claimed, now + 25 * HOUR)).toBe(true);
});

it('keeps a gift being collected when another one is opened', () => {
  const store = useGiftStore.getState();
  store.addWaiting(FIRST);
  store.patchWaiting(FIRST.index, { claimUserOpHash: '0xhash', claimSentAt: 1 });
  store.addWaiting(SECOND);
  // Its own link opened again, and a wrong one with its number.
  store.addWaiting(FIRST);
  store.addWaiting({ ...FIRST, key: '0xwrong' });

  expect(waitingGift(FIRST.index)).toEqual({
    ...FIRST,
    claimUserOpHash: '0xhash',
    claimSentAt: 1,
  });
  expect(waitingGift(SECOND.index)).toEqual(SECOND);
});

it('drops a failed claim but keeps the gift, and forgets only the gift asked about', () => {
  const store = useGiftStore.getState();
  store.addWaiting(FIRST);
  store.addWaiting(SECOND);
  store.patchWaiting(FIRST.index, { claimUserOpHash: '0xhash', claimUserId: 'me', claimSentAt: 1 });
  store.dropClaim(FIRST.index);
  expect(waitingGift(FIRST.index)).toEqual(FIRST);

  store.clearWaiting(FIRST.index);
  expect(useGiftStore.getState().waiting).toEqual([SECOND]);
});
