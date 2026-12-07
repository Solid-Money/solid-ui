/// <reference types="jest" />

import { fetchPoints } from '@/lib/api';
import { Points } from '@/lib/types';
import { usePointsStore } from '@/store/usePointsStore';

// MMKV is a native module — back the persisted store with plain memory here.
// (jest.mock is hoisted above the import by babel-jest.)
jest.mock('@/lib/mmvkStorage', () => {
  const memory = new Map<string, string>();
  return {
    __esModule: true,
    default: () => ({
      setItem: (key: string, value: string) => memory.set(key, value),
      getItem: (key: string) => memory.get(key) ?? null,
      removeItem: (key: string) => memory.delete(key),
    }),
  };
});
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('@/lib/config', () => ({ USER: { pointsStorageKey: 'points-test' } }));
jest.mock('@/lib/api', () => ({ fetchPoints: jest.fn() }));
jest.mock('@/lib/utils', () => ({ withRefreshToken: (read: () => unknown) => read() }));

const mockFetchPoints = fetchPoints as jest.MockedFunction<typeof fetchPoints>;

const pointsWith = (userRefferer: string): Points => ({
  nextRewardTime: 0,
  pointsLast24Hours: 0,
  userRewardsSummary: { totalPoints: 0, rewardsByType: [] },
  userRefferer,
  leaderboardPosition: 0,
});

/** A read that stays open until the test answers it. */
const openRead = () => {
  let answer!: (points: Points) => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<Points>((resolve, reject) => {
    answer = resolve;
    fail = reject;
  });
  return { promise, answer, fail };
};

describe('points store', () => {
  beforeEach(() => {
    mockFetchPoints.mockReset();
    usePointsStore.getState().reset();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('runs a forced refresh after the read that is already running', async () => {
    const first = openRead();
    mockFetchPoints.mockReturnValueOnce(first.promise).mockResolvedValueOnce(pointsWith('friend'));

    const running = usePointsStore.getState().fetchPoints();
    const forced = usePointsStore.getState().fetchPoints({ force: true });
    expect(mockFetchPoints).toHaveBeenCalledTimes(1);

    // The first read started before the referrer was added.
    first.answer(pointsWith(''));
    await Promise.all([running, forced]);

    expect(mockFetchPoints).toHaveBeenCalledTimes(2);
    expect(usePointsStore.getState().points.userRefferer).toBe('friend');
    expect(usePointsStore.getState().isLoading).toBe(false);
  });

  it('still skips a plain refresh while a read is running', async () => {
    const first = openRead();
    mockFetchPoints.mockReturnValueOnce(first.promise);

    const running = usePointsStore.getState().fetchPoints();
    await usePointsStore.getState().fetchPoints();
    first.answer(pointsWith(''));
    await running;

    expect(mockFetchPoints).toHaveBeenCalledTimes(1);
  });

  it('runs the forced refresh even when the running read fails', async () => {
    const first = openRead();
    mockFetchPoints.mockReturnValueOnce(first.promise).mockResolvedValueOnce(pointsWith('friend'));

    const running = usePointsStore.getState().fetchPoints();
    const forced = usePointsStore.getState().fetchPoints({ force: true });
    first.fail(new Error('offline'));
    await Promise.all([running, forced]);

    expect(usePointsStore.getState().points.userRefferer).toBe('friend');
    expect(usePointsStore.getState().error).toBeNull();
  });

  it('keeps an added referrer when the refresh fails or an older read answers', async () => {
    usePointsStore.getState().markReferrerAdded();

    mockFetchPoints.mockRejectedValueOnce(new Error('offline'));
    await usePointsStore.getState().fetchPoints({ force: true });
    expect(usePointsStore.getState().referrerAdded).toBe(true);

    mockFetchPoints.mockResolvedValueOnce(pointsWith(''));
    await usePointsStore.getState().fetchPoints({ force: true });
    expect(usePointsStore.getState().points.userRefferer).toBe('');
    expect(usePointsStore.getState().referrerAdded).toBe(true);
  });

  it('forgets the added referrer when the account changes', () => {
    usePointsStore.getState().markReferrerAdded();
    usePointsStore.getState().reset();
    expect(usePointsStore.getState().referrerAdded).toBe(false);
  });
});
