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

  it('never throws, and keeps its place, when the backend does not have the endpoint', async () => {
    useActivityStore.setState({ deletedSyncedUntil: { account: '2026-12-01T00:00:00.000Z' } });
    (fetchDeletedActivityIds as jest.Mock).mockRejectedValue({ status: 404 });
    await expect(syncDeletedActivity('account')).resolves.toBeUndefined();
    expect(useActivityStore.getState().deletedSyncedUntil.account).toBe('2026-12-01T00:00:00.000Z');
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
