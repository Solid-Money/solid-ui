import { fetchDeletedActivityIds } from '@/lib/api';
import { syncDeletedActivity } from '@/lib/syncDeletedActivity';
import { ActivityEvent, TransactionStatus, TransactionType } from '@/lib/types';
import { useActivityStore } from '@/store/useActivityStore';

jest.mock('@/lib/config', () => ({ USER: 'user' }));
jest.mock('@/lib/mmvkStorage', () => ({
  __esModule: true,
  default: () => ({ getItem: () => null, setItem: jest.fn() }),
}));
jest.mock('@/lib/utils', () => ({ withRefreshToken: (fn: () => unknown) => fn() }));
jest.mock('@/lib/api', () => ({ fetchDeletedActivityIds: jest.fn() }));

const row = (id: string): ActivityEvent => ({
  clientTxId: id,
  type: TransactionType.SEND,
  status: TransactionStatus.SUCCESS,
  title: 'Send',
  amount: '0',
  symbol: 'USDC',
  timestamp: '123',
});

describe('dropping rows the backend hid while the app was closed', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useActivityStore.setState({
      events: { account: [row('webhook_poison'), row('kept')] },
      deletedSyncedUntil: {},
      hiddenIds: {},
    });
  });

  it('flags the hidden rows and remembers where it read up to', async () => {
    (fetchDeletedActivityIds as jest.Mock).mockResolvedValue({
      clientTxIds: ['webhook_poison', 'not-stored'],
      until: '2026-12-09T10:00:00.000Z',
      hasMore: false,
    });
    await syncDeletedActivity('account');

    const rows = useActivityStore.getState().events.account;
    expect(rows.find(r => r.clientTxId === 'webhook_poison')?.deleted).toBe(true);
    expect(rows.find(r => r.clientTxId === 'kept')?.deleted).toBeFalsy();
    expect(useActivityStore.getState().deletedSyncedUntil.account).toBe('2026-12-09T10:00:00.000Z');
    expect(fetchDeletedActivityIds).toHaveBeenCalledWith(undefined);
  });

  it('reads on from the last point, page after page', async () => {
    useActivityStore.setState({ deletedSyncedUntil: { account: '2026-12-01T00:00:00.000Z' } });
    (fetchDeletedActivityIds as jest.Mock)
      .mockResolvedValueOnce({ clientTxIds: [], until: '2026-12-05T00:00:00.000Z', hasMore: true })
      .mockResolvedValueOnce({
        clientTxIds: ['kept'],
        until: '2026-12-09T00:00:00.000Z',
        hasMore: false,
      });
    await syncDeletedActivity('account');

    expect(fetchDeletedActivityIds).toHaveBeenNthCalledWith(1, '2026-12-01T00:00:00.000Z');
    expect(fetchDeletedActivityIds).toHaveBeenNthCalledWith(2, '2026-12-05T00:00:00.000Z');
    const rows = useActivityStore.getState().events.account;
    expect(rows.find(r => r.clientTxId === 'kept')?.deleted).toBe(true);
    expect(useActivityStore.getState().deletedSyncedUntil.account).toBe('2026-12-09T00:00:00.000Z');
  });

  it('resumes after the last row, not its time, when the server names it', async () => {
    // One bulk hide: every row of the first page shares a time.
    const tied = '2026-12-05T00:00:00.000Z';
    const next = `${tied}~0000000000000000001001f3`;
    (fetchDeletedActivityIds as jest.Mock)
      .mockResolvedValueOnce({ clientTxIds: ['webhook_poison'], until: tied, hasMore: true, next })
      .mockResolvedValueOnce({
        clientTxIds: ['kept'],
        until: '2026-12-09T00:00:00.000Z',
        hasMore: false,
        next: '2026-12-09T00:00:00.000Z',
      });
    await syncDeletedActivity('account');

    expect(fetchDeletedActivityIds).toHaveBeenNthCalledWith(2, next);
    expect(useActivityStore.getState().events.account.every(r => r.deleted)).toBe(true);
    expect(useActivityStore.getState().deletedSyncedUntil.account).toBe('2026-12-09T00:00:00.000Z');
  });

  it('never throws, and keeps its place, when the backend does not have the endpoint', async () => {
    useActivityStore.setState({ deletedSyncedUntil: { account: '2026-12-01T00:00:00.000Z' } });
    (fetchDeletedActivityIds as jest.Mock).mockRejectedValue({ status: 404 });
    await expect(syncDeletedActivity('account')).resolves.toBeUndefined();
    expect(useActivityStore.getState().deletedSyncedUntil.account).toBe('2026-12-01T00:00:00.000Z');
  });

  // Hides are re-applied for a day: these happen a minute ago.
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

  it('keeps a row hidden when a copy fetched before the hide lands after the sync', async () => {
    (fetchDeletedActivityIds as jest.Mock).mockResolvedValue({
      clientTxIds: ['webhook_poison', 'not-stored'],
      until: minutesAgo(1),
      hasMore: false,
    });
    await syncDeletedActivity('account');

    // A history page read before the server hid both rows: they were still live then.
    const before = minutesAgo(5);
    useActivityStore.getState().bulkUpsertEvent('account', [
      { ...row('webhook_poison'), deleted: false, updatedAt: before },
      { ...row('not-stored'), deleted: false, updatedAt: before },
    ]);
    useActivityStore
      .getState()
      .upsertEvent('account', { ...row('webhook_poison'), deleted: false, updatedAt: before });

    const rows = useActivityStore.getState().events.account;
    expect(rows.find(r => r.clientTxId === 'webhook_poison')?.deleted).toBe(true);
    expect(rows.find(r => r.clientTxId === 'not-stored')?.deleted).toBe(true);
    expect(rows.find(r => r.clientTxId === 'kept')?.deleted).toBeFalsy();
  });

  it('shows a hidden row again when the server restores it later', async () => {
    (fetchDeletedActivityIds as jest.Mock).mockResolvedValue({
      clientTxIds: ['webhook_poison'],
      until: minutesAgo(10),
      hasMore: false,
    });
    await syncDeletedActivity('account');

    useActivityStore
      .getState()
      .bulkUpsertEvent('account', [
        { ...row('webhook_poison'), deleted: false, updatedAt: minutesAgo(1) },
      ]);
    const rows = useActivityStore.getState().events.account;
    expect(rows.find(r => r.clientTxId === 'webhook_poison')?.deleted).toBe(false);
  });

  it.each([
    ['one copy', 'upsertEvent'],
    ['a page of copies', 'bulkUpsertEvent'],
  ])('keeps a restored row shown when %s from before the restore lands late', async (_, method) => {
    (fetchDeletedActivityIds as jest.Mock).mockResolvedValue({
      clientTxIds: ['webhook_poison'],
      until: minutesAgo(10),
      hasMore: false,
    });
    await syncDeletedActivity('account');

    const store = useActivityStore.getState();
    const upsert = (event: ActivityEvent) =>
      method === 'upsertEvent'
        ? store.upsertEvent('account', event)
        : store.bulkUpsertEvent('account', [event]);
    // Restored by the server after the hide, then a copy read before the hide.
    const restoredAt = minutesAgo(5);
    upsert({ ...row('webhook_poison'), deleted: false, updatedAt: restoredAt });
    upsert({ ...row('webhook_poison'), deleted: false, updatedAt: minutesAgo(15) });

    const restored = useActivityStore
      .getState()
      .events.account.find(r => r.clientTxId === 'webhook_poison');
    expect(restored?.deleted).toBe(false);
    expect(restored?.updatedAt).toBe(restoredAt);
  });

  it('lets a hide older than a day go', async () => {
    (fetchDeletedActivityIds as jest.Mock).mockResolvedValue({
      clientTxIds: ['not-stored'],
      until: minutesAgo(25 * 60),
      hasMore: false,
    });
    await syncDeletedActivity('account');
    expect(useActivityStore.getState().hiddenIds.account).toEqual({});
  });

  it('stops when another account is selected meanwhile', async () => {
    (fetchDeletedActivityIds as jest.Mock).mockResolvedValue({
      clientTxIds: ['webhook_poison'],
      until: '2026-12-09T00:00:00.000Z',
      hasMore: false,
    });
    await syncDeletedActivity('account', () => false);
    expect(useActivityStore.getState().events.account.some(r => r.deleted)).toBe(false);
  });
});
