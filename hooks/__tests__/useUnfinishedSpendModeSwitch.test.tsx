import React from 'react';

import {
  isSpendModeSwitchUnfinished,
  useUnfinishedSpendModeSwitch,
} from '@/hooks/useUnfinishedSpendModeSwitch';

const { act, create } = jest.requireActual('react-test-renderer');

let mockRegistration: any;
let mockBaseMode: any;
// Each read reports its own flight, so a read of anything else cannot hold the answer back.
let mockFuseReading = false;
let mockBaseReading = false;
// Offline: the read waits with its cached answer, and is not fetching.
let mockFusePaused = false;
let mockBasePaused = false;
// When each answer arrived. Base after Fuse unless a test says otherwise.
let mockFuseUpdatedAt = 1;
let mockBaseUpdatedAt = 2;
const mockRefetchBase = jest.fn(() => Promise.resolve());
let mockUsers: any[];
let mockSafeAddress: string;
let mockModuleAddress: string;
const mockUseBaseSpendMode = jest.fn();
jest.mock('@/hooks/useCardSpendRegistration', () => ({
  useCardSpendRegistration: () => ({
    ...mockRegistration,
    isFetching: mockFuseReading,
    isReadPaused: mockFusePaused,
    updatedAt: mockFuseUpdatedAt,
  }),
}));
jest.mock('@/hooks/useCardCreditPositions', () => ({
  useBaseSpendMode: (options: any) => {
    mockUseBaseSpendMode(options);
    return {
      ...mockBaseMode,
      isFetching: mockBaseReading,
      isReadPaused: mockBasePaused,
      updatedAt: mockBaseUpdatedAt,
      moduleAddress: mockModuleAddress,
      refetch: mockRefetchBase,
    };
  },
}));
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({ user: { safeAddress: mockSafeAddress } }),
}));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: (selector: any) => selector({ users: mockUsers }),
}));

let result: ReturnType<typeof useUnfinishedSpendModeSwitch>;
const Probe = () => {
  const current = useUnfinishedSpendModeSwitch();
  React.useEffect(() => {
    result = current;
  }, [current]);
  return null;
};
const read = () => {
  let root: any;
  act(() => {
    root = create(<Probe />);
  });
  act(() => root.unmount());
  return result;
};

beforeEach(() => {
  mockUseBaseSpendMode.mockClear();
  mockFuseReading = false;
  mockBaseReading = false;
  mockFusePaused = false;
  mockBasePaused = false;
  mockFuseUpdatedAt = 1;
  mockBaseUpdatedAt = 2;
  mockRefetchBase.mockClear();
  mockUsers = [{ userId: 'user-1', selected: true }];
  mockSafeAddress = '0xSafe1';
  mockModuleAddress = '0xModule1';
  mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: true };
  mockBaseMode = { mode: 'cash', isLoading: false, isError: false };
});

test('reports a switch that reached Fuse and not Base', () => {
  expect(read()).toEqual({ mode: 'credit', baseMode: 'cash' });
});

test('reports nothing when both sides hold the same mode', () => {
  mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
  expect(read()).toBeNull();
});

test('reports nothing while Base has not answered or could not be read', () => {
  mockBaseMode = { mode: null, isLoading: true, isError: false };
  expect(read()).toBeNull();
  mockBaseMode = { mode: null, isLoading: false, isError: true };
  expect(read()).toBeNull();
});

test('reports nothing while a Fuse switch is still armed', () => {
  mockRegistration = { mode: 'cash', pendingMode: 'credit', canChangeMode: true };
  mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
  expect(read()).toBeNull();
});

test('does not read Base for a cardholder who cannot change mode', () => {
  mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: false };
  mockBaseMode = { mode: null, isLoading: false, isError: false };
  expect(read()).toBeNull();
  expect(mockUseBaseSpendMode).toHaveBeenLastCalledWith({ enabled: false });
});

describe('while the reads are refetching', () => {
  let root: any;
  const mount = () => {
    act(() => {
      root = create(<Probe />);
    });
    return result;
  };
  const rerender = () => {
    act(() => root.update(<Probe />));
    return result;
  };
  afterEach(() => act(() => root.unmount()));

  test('gives no false warning after a switch that fully worked', () => {
    mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: true };
    mockBaseMode = { mode: 'cash', isLoading: false, isError: false };
    expect(mount()).toBeNull();

    // The switch finished and both reads refetch. Fuse answers first: new mode against Base's old.
    mockFuseReading = true;
    mockBaseReading = true;
    expect(rerender()).toBeNull();
    mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: true };
    mockFuseReading = false;
    expect(rerender()).toBeNull();

    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    mockBaseReading = false;
    expect(rerender()).toBeNull();
  });

  test('gives no false warning when Base answers first', () => {
    mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: true };
    mockBaseMode = { mode: 'cash', isLoading: false, isError: false };
    expect(mount()).toBeNull();

    mockFuseReading = true;
    mockBaseReading = true;
    expect(rerender()).toBeNull();
    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    mockBaseReading = false;
    expect(rerender()).toBeNull();
  });

  test('still warns once both reads settle on different modes', () => {
    mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: true };
    mockBaseMode = { mode: 'cash', isLoading: false, isError: false };
    expect(mount()).toBeNull();

    mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: true };
    mockBaseReading = true;
    expect(rerender()).toBeNull();
    mockBaseReading = false;
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });
  });

  test('keeps a real warning up through a refetch, and drops it once the reads agree', () => {
    expect(mount()).toEqual({ mode: 'credit', baseMode: 'cash' });

    mockFuseReading = true;
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });

    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });
    mockFuseReading = false;
    expect(rerender()).toBeNull();
  });

  test('reports nothing when first shown mid-read', () => {
    mockBaseReading = true;
    expect(mount()).toBeNull();
  });

  test('does not carry a warning over to another account', () => {
    expect(mount()).toEqual({ mode: 'credit', baseMode: 'cash' });

    // Another account is selected and its reads start: the first account's warning is not its own.
    mockUsers = [
      { userId: 'user-1', selected: false },
      { userId: 'user-2', selected: true },
    ];
    mockSafeAddress = '0xSafe2';
    mockFuseReading = true;
    mockBaseReading = true;
    expect(rerender()).toBeNull();

    mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: true };
    mockFuseReading = false;
    mockBaseReading = false;
    expect(rerender()).toBeNull();
  });

  test('does not carry a warning over to another Base module', () => {
    expect(mount()).toEqual({ mode: 'credit', baseMode: 'cash' });

    // The backend names another module: the Base read starts over, with no answer yet.
    mockModuleAddress = '0xModule2';
    mockBaseMode = { mode: null, isLoading: true, isError: false };
    mockBaseReading = true;
    expect(rerender()).toBeNull();

    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    mockBaseReading = false;
    expect(rerender()).toBeNull();
  });

  test('drops a kept warning as soon as a switch is armed, even mid-read', () => {
    expect(mount()).toEqual({ mode: 'credit', baseMode: 'cash' });

    mockBaseReading = true;
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });
    mockRegistration = { mode: 'credit', pendingMode: 'cash', canChangeMode: true };
    expect(rerender()).toBeNull();

    // And it does not come back while that same read is still in flight.
    mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: true };
    expect(rerender()).toBeNull();
  });

  test('gives no false warning while Base waits offline with its old answer', () => {
    mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: true };
    mockBaseMode = { mode: 'cash', isLoading: false, isError: false };
    expect(mount()).toBeNull();

    // The switch worked; Fuse has the new mode, Base's refetch waits for the network.
    mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: true };
    mockBasePaused = true;
    expect(rerender()).toBeNull();

    mockBasePaused = false;
    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    expect(rerender()).toBeNull();
  });

  test('keeps a real warning up while a read waits offline', () => {
    expect(mount()).toEqual({ mode: 'credit', baseMode: 'cash' });
    mockFusePaused = true;
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });
  });

  test('gives no false warning when only the registration refreshed, and asks Base again', () => {
    mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: true };
    mockBaseMode = { mode: 'cash', isLoading: false, isError: false };
    expect(mount()).toBeNull();

    // Both sides moved elsewhere; only the registration has been read since.
    mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: true };
    mockFuseUpdatedAt = 3;
    expect(rerender()).toBeNull();
    expect(mockRefetchBase).toHaveBeenCalledTimes(1);

    // Once only, even if that read fails and Base stays behind.
    expect(rerender()).toBeNull();
    expect(mockRefetchBase).toHaveBeenCalledTimes(1);

    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    mockBaseUpdatedAt = 4;
    expect(rerender()).toBeNull();
  });

  test('still warns when Base, asked again, keeps the old mode', () => {
    expect(mount()).toEqual({ mode: 'credit', baseMode: 'cash' });

    mockFuseUpdatedAt = 3;
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });
    expect(mockRefetchBase).toHaveBeenCalledTimes(1);

    mockBaseUpdatedAt = 4;
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });
  });

  test('asks the new Base module again for a Fuse answer the old one was already asked for', () => {
    mockFuseUpdatedAt = 3;
    expect(mount()).toBeNull();
    expect(mockRefetchBase).toHaveBeenCalledTimes(1);

    // The backend names another module, whose cached answer is also older than that Fuse answer.
    mockModuleAddress = '0xModule2';
    expect(rerender()).toBeNull();
    expect(mockRefetchBase).toHaveBeenCalledTimes(2);

    // Still once only for the same module and Fuse answer.
    expect(rerender()).toBeNull();
    expect(mockRefetchBase).toHaveBeenCalledTimes(2);
  });

  test('does not ask Base again when the two answers agree', () => {
    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    mockFuseUpdatedAt = 3;
    expect(mount()).toBeNull();
    expect(mockRefetchBase).not.toHaveBeenCalled();
  });

  test('drops a kept warning once the mode cannot be changed, even mid-read', () => {
    expect(mount()).toEqual({ mode: 'credit', baseMode: 'cash' });

    mockBaseReading = true;
    mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: false };
    expect(rerender()).toBeNull();

    // And it does not come back if changing is allowed again while that read is in flight.
    mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: true };
    expect(rerender()).toBeNull();
  });
});

test('isSpendModeSwitchUnfinished', () => {
  expect(isSpendModeSwitchUnfinished('credit', 'cash', null)).toBe(true);
  expect(isSpendModeSwitchUnfinished('smart', 'smart', null)).toBe(false);
  expect(isSpendModeSwitchUnfinished('credit', null, null)).toBe(false);
  expect(isSpendModeSwitchUnfinished('cash', 'credit', 'credit')).toBe(false);
});
