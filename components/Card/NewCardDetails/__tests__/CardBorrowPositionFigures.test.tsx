import React from 'react';

import { useCardBorrowPositionFigures } from '@/components/Card/NewCardDetails/SpendMode/useCreditModeFigures';

const { act, create } = jest.requireActual('react-test-renderer');

const mockBaseGate = {
  isLive: false,
  isLoading: false,
  isError: false,
  refetchGate: jest.fn(),
};
let mockV2ReadUnavailable: boolean;
const mockBasePosition = {
  isPending: false,
  fetchStatus: 'idle',
  isError: false,
};

jest.mock('@/hooks/useCardCreditPositions', () => ({
  useBaseCreditInstance: () => mockBaseGate,
  useCardCreditPositions: () => ({ data: { base: null, fuse: null }, base: mockBasePosition }),
}));
jest.mock('@/hooks/useCardSpendRegistration', () => ({
  useCardSpendRegistration: () => ({
    position: null,
    borrowApyPerSecond: 0n,
    isReadPending: false,
    readError: null,
    isV2ReadUnavailable: mockV2ReadUnavailable,
  }),
}));
jest.mock('@/hooks/useCollateralOrder', () => ({
  useCollateralOrder: () => ({ order: [], canEdit: false }),
}));
jest.mock('@/hooks/useMainCurrency', () => ({
  useCardDisplayCurrency: () => ({ formatMicroUsd: (value: bigint) => value.toString() }),
}));

const readSummary = () => {
  const results: ReturnType<typeof useCardBorrowPositionFigures>[] = [];
  const Probe = () => {
    results.push(useCardBorrowPositionFigures({ canBorrow: true, showsBorrowPosition: false }));
    return null;
  };
  let root: ReturnType<typeof create>;
  act(() => {
    root = create(<Probe />);
  });
  act(() => root.unmount());
  return results.at(-1);
};

beforeEach(() => {
  mockV2ReadUnavailable = false;
  Object.assign(mockBaseGate, { isLive: false, isLoading: false, isError: false });
  Object.assign(mockBasePosition, { isPending: false, fetchStatus: 'idle', isError: false });
});

it('accepts a confirmed absent Base position without an error', () => {
  expect(readSummary()).toMatchObject({ isLoading: false, isError: false, figures: null });
});

it('reports an unavailable position if the Base access check fails', () => {
  mockBaseGate.isError = true;

  expect(readSummary()).toMatchObject({ isError: true, figures: null });
});

it('reports a failed read for a live Base position', () => {
  mockBaseGate.isLive = true;
  mockBasePosition.isError = true;

  expect(readSummary()).toMatchObject({ isError: true, figures: null });
});

it('waits on a live Base read paused offline', () => {
  mockBaseGate.isLive = true;
  mockBasePosition.isPending = true;
  mockBasePosition.fetchStatus = 'paused';

  expect(readSummary()).toMatchObject({ isLoading: true, isError: false, figures: null });
});

it('reports an unavailable position when the configured Fuse v2 read fails', () => {
  mockV2ReadUnavailable = true;

  expect(readSummary()).toMatchObject({ isLoading: false, isError: true, figures: null });
});
