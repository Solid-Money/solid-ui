import React from 'react';

import {
  isSpendModeSwitchUnfinished,
  useUnfinishedSpendModeSwitch,
} from '@/hooks/useUnfinishedSpendModeSwitch';

const { act, create } = jest.requireActual('react-test-renderer');

let mockRegistration: any;
let mockBaseMode: any;
let mockReadsInFlight = 0;
const mockUseIsFetching = jest.fn();
const mockUseBaseSpendMode = jest.fn();
jest.mock('@tanstack/react-query', () => ({
  useIsFetching: (filters: any) => {
    mockUseIsFetching(filters);
    return mockReadsInFlight;
  },
}));
jest.mock('@/hooks/useCardSpendRegistration', () => ({
  CARD_SPEND_REGISTRATION_QUERY_KEY: 'cardSpendRegistration',
  useCardSpendRegistration: () => mockRegistration,
}));
jest.mock('@/hooks/useCardCreditPositions', () => ({
  useBaseSpendMode: (options: any) => {
    mockUseBaseSpendMode(options);
    return mockBaseMode;
  },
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
  mockUseIsFetching.mockClear();
  mockReadsInFlight = 0;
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

  test('watches every read under the spend registration key', () => {
    mount();
    expect(mockUseIsFetching).toHaveBeenLastCalledWith({ queryKey: ['cardSpendRegistration'] });
  });

  test('gives no false warning after a switch that fully worked', () => {
    mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: true };
    mockBaseMode = { mode: 'cash', isLoading: false, isError: false };
    expect(mount()).toBeNull();

    // The switch finished and both reads refetch. Fuse answers first: new mode against Base's old.
    mockReadsInFlight = 2;
    expect(rerender()).toBeNull();
    mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: true };
    mockReadsInFlight = 1;
    expect(rerender()).toBeNull();

    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    mockReadsInFlight = 0;
    expect(rerender()).toBeNull();
  });

  test('gives no false warning when Base answers first', () => {
    mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: true };
    mockBaseMode = { mode: 'cash', isLoading: false, isError: false };
    expect(mount()).toBeNull();

    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    mockReadsInFlight = 1;
    expect(rerender()).toBeNull();
  });

  test('still warns once both reads settle on different modes', () => {
    mockRegistration = { mode: 'cash', pendingMode: null, canChangeMode: true };
    mockBaseMode = { mode: 'cash', isLoading: false, isError: false };
    expect(mount()).toBeNull();

    mockRegistration = { mode: 'credit', pendingMode: null, canChangeMode: true };
    mockReadsInFlight = 1;
    expect(rerender()).toBeNull();
    mockReadsInFlight = 0;
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });
  });

  test('keeps a real warning up through a refetch, and drops it once the reads agree', () => {
    expect(mount()).toEqual({ mode: 'credit', baseMode: 'cash' });

    mockReadsInFlight = 1;
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });

    mockBaseMode = { mode: 'credit', isLoading: false, isError: false };
    expect(rerender()).toEqual({ mode: 'credit', baseMode: 'cash' });
    mockReadsInFlight = 0;
    expect(rerender()).toBeNull();
  });

  test('reports nothing when first shown mid-read', () => {
    mockReadsInFlight = 1;
    expect(mount()).toBeNull();
  });
});

test('isSpendModeSwitchUnfinished', () => {
  expect(isSpendModeSwitchUnfinished('credit', 'cash', null)).toBe(true);
  expect(isSpendModeSwitchUnfinished('smart', 'smart', null)).toBe(false);
  expect(isSpendModeSwitchUnfinished('credit', null, null)).toBe(false);
  expect(isSpendModeSwitchUnfinished('cash', 'credit', 'credit')).toBe(false);
});
