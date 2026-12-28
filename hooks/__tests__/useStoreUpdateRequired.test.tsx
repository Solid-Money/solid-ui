import React from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';

import { useStoreUpdateRequired } from '@/hooks/useStoreUpdateRequired';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

const mockApplication = { nativeApplicationVersion: '2.2.1' as string | null };
jest.mock('expo-application', () => ({
  get nativeApplicationVersion() {
    return mockApplication.nativeApplicationVersion;
  },
}));

const mockRead = jest.fn();
jest.mock('@/lib/appVersion', () => ({
  ...jest.requireActual('@/lib/appVersion'),
  fetchMinimumAppVersion: (platform: string) => mockRead(platform),
}));

const NOW = 1_800_000_000_000;
const RECHECK_AFTER_MS = 15 * 60 * 1000;
const originalOS = Platform.OS;
const listeners = new Set<(state: AppStateStatus) => void>();
type Result = ReturnType<typeof useStoreUpdateRequired>;

describe('useStoreUpdateRequired', () => {
  let renderer: ReturnType<typeof create> | undefined;
  const results: Result[] = [];
  const Probe = () => {
    const result = useStoreUpdateRequired();
    React.useEffect(() => {
      results.push(result);
    });
    return null;
  };
  const latest = () => results[results.length - 1];
  const mount = async () => {
    await act(async () => {
      renderer = create(<Probe />);
    });
  };
  const foregroundAfter = async (ms: number) => {
    jest.setSystemTime(Date.now() + ms);
    await act(async () => {
      listeners.forEach(listener => listener('active'));
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    results.length = 0;
    mockApplication.nativeApplicationVersion = '2.2.1';
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) } as ReturnType<
        typeof AppState.addEventListener
      >;
    });
    mockRead.mockReset();
  });

  afterEach(() => {
    act(() => renderer?.unmount());
    renderer = undefined;
    listeners.clear();
    jest.restoreAllMocks();
    jest.useRealTimers();
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
  });

  it('blocks a build below the minimum for its platform', async () => {
    mockRead.mockResolvedValue({ ok: true, minimum: '2.2.2' });
    await mount();
    expect(mockRead).toHaveBeenCalledWith('ios');
    expect(latest()).toMatchObject({ required: true, installed: '2.2.1', minimum: '2.2.2' });
  });

  it('lets a build at or above the minimum run', async () => {
    mockApplication.nativeApplicationVersion = '2.2.2';
    mockRead.mockResolvedValue({ ok: true, minimum: '2.2.2' });
    await mount();
    expect(latest().required).toBe(false);
  });

  it('lets the app run when there is no minimum, or it cannot be read', async () => {
    mockRead.mockResolvedValue({ ok: true, minimum: null });
    await mount();
    expect(latest().required).toBe(false);

    act(() => renderer?.unmount());
    mockRead.mockResolvedValue({ ok: false });
    await mount();
    expect(latest().required).toBe(false);
  });

  it('keeps a build blocked through a failed recheck, and lifts it when the minimum is cleared', async () => {
    mockRead.mockResolvedValueOnce({ ok: true, minimum: '2.2.2' });
    await mount();
    expect(latest().required).toBe(true);

    mockRead.mockResolvedValueOnce({ ok: false });
    await foregroundAfter(RECHECK_AFTER_MS);
    expect(latest().required).toBe(true);

    mockRead.mockResolvedValueOnce({ ok: true, minimum: null });
    await foregroundAfter(RECHECK_AFTER_MS);
    expect(latest().required).toBe(false);
  });

  it('checks again on returning to the app only after the recheck interval', async () => {
    mockRead.mockResolvedValue({ ok: true, minimum: null });
    await mount();
    await foregroundAfter(RECHECK_AFTER_MS - 1);
    expect(mockRead).toHaveBeenCalledTimes(1);

    await foregroundAfter(1);
    expect(mockRead).toHaveBeenCalledTimes(2);
  });

  it('never checks or blocks on web', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    await mount();
    expect(mockRead).not.toHaveBeenCalled();
    expect(latest().required).toBe(false);
  });
});
