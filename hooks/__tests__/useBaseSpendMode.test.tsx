import React from 'react';
import { ContractFunctionZeroDataError } from 'viem';
import { base } from 'viem/chains';

import { BASE_SPEND_DEPLOYMENT } from '@/constants/spendModuleDeployments';
import { readCreditInstance, useBaseSpendMode } from '@/hooks/useCardCreditPositions';
import { publicClient } from '@/lib/wagmi';

const { act, create } = jest.requireActual('react-test-renderer');

let mockAccess: any;
let mockDeployments: any;
let mockModeQuery: any;

jest.mock('@/lib/wagmi', () => ({ publicClient: jest.fn() }));
jest.mock('@tanstack/react-query', () => ({ useQuery: () => mockModeQuery }));
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({ user: { safeAddress: '0x00000000000000000000000000000000000000aa' } }),
}));
jest.mock('@/hooks/useCardSpendModeAccess', () => ({
  useCardSpendModeAccess: () => mockAccess,
}));
jest.mock('@/hooks/useEuroSpendEnablement', () => ({
  useCardSpendDeployments: () => mockDeployments,
}));
jest.mock('@/hooks/useCardSpendRegistration', () => ({
  CARD_SPEND_REGISTRATION_QUERY_KEY: 'cardSpendRegistration',
  creditHeadroom: jest.fn(),
  lensCredit: jest.fn(),
  readBaseModeState: jest.fn(),
}));

const readBaseMode = () => {
  let result: ReturnType<typeof useBaseSpendMode> | undefined;
  const Probe = () => {
    const baseMode = useBaseSpendMode({ enabled: true });
    React.useEffect(() => {
      result = baseMode;
    }, [baseMode]);
    return null;
  };
  let root: ReturnType<typeof create>;
  act(() => {
    root = create(<Probe />);
  });
  act(() => root.unmount());
  return result!;
};

beforeEach(() => {
  mockAccess = {
    isEnabled: false,
    isLoading: false,
    isError: false,
    hasAnswer: true,
    refetch: jest.fn(() => Promise.resolve()),
  };
  mockDeployments = {
    data: undefined,
    isPending: false,
    fetchStatus: 'idle',
    isError: false,
    refetch: jest.fn(() => Promise.resolve()),
  };
  // The mode read is disabled without a live Base, so it never answers or fails.
  mockModeQuery = {
    data: undefined,
    isPending: true,
    fetchStatus: 'idle',
    isError: false,
    refetch: jest.fn(() => Promise.resolve()),
  };
});

it('keeps a known "no Base" when only a refresh of the gate fails', async () => {
  mockAccess.isError = true;

  const baseMode = readBaseMode();

  expect(baseMode).toMatchObject({ mode: null, isLoading: false, isError: false });
  // The failed gate is still the one a retry goes to.
  await baseMode.refetch();
  expect(mockAccess.refetch).toHaveBeenCalledTimes(1);
  expect(mockModeQuery.refetch).not.toHaveBeenCalled();
});

it('reads the mode again after retrying a gate that failed with its last answer kept', async () => {
  const lens = jest.replaceProperty(
    BASE_SPEND_DEPLOYMENT,
    'spendLensAddress',
    '0x00000000000000000000000000000000000000cc',
  );
  mockAccess.isEnabled = true;
  mockDeployments = {
    ...mockDeployments,
    data: {
      cohortEnabled: true,
      deployments: [
        {
          chainId: 8453,
          enabled: true,
          available: true,
          moduleAddress: '0x00000000000000000000000000000000000000bb',
        },
      ],
    },
    isError: true,
  };
  mockModeQuery = { ...mockModeQuery, data: { live: true, mode: 'cash' }, isPending: false };

  const baseMode = readBaseMode();

  expect(baseMode).toMatchObject({ mode: 'cash', isError: false });
  await baseMode.refetch();
  expect(mockDeployments.refetch).toHaveBeenCalledTimes(1);
  expect(mockAccess.refetch).not.toHaveBeenCalled();
  expect(mockModeQuery.refetch).toHaveBeenCalledTimes(1);
  lens.restore();
});

it('is unreadable when the gate failed before it ever answered', () => {
  mockAccess.isError = true;
  mockAccess.hasAnswer = false;

  expect(readBaseMode()).toMatchObject({ mode: null, isLoading: false, isError: true });
});

it.each([true, false])(
  'handles a failed credit lens read with registration %s',
  async registered => {
    const safe = '0x00000000000000000000000000000000000000aa';
    const moduleAddress = '0x00000000000000000000000000000000000000bb';
    const lens = '0x00000000000000000000000000000000000000cc';
    const error = new ContractFunctionZeroDataError({ functionName: 'availableToSpend' });
    const client = {
      getBlockNumber: jest.fn().mockResolvedValue(10n),
      multicall: jest
        .fn()
        .mockResolvedValue([
          { status: 'success', result: moduleAddress },
          { status: 'success', result: lens },
          { status: 'failure', error },
          ...Array.from({ length: 8 }, () => ({ status: 'success', result: 0n })),
        ]),
      readContract: jest.fn().mockResolvedValue(registered),
    };
    jest.mocked(publicClient).mockReturnValue(client as unknown as ReturnType<typeof publicClient>);

    const read = readCreditInstance(base.id, moduleAddress, lens, safe);
    if (registered) await expect(read).rejects.toBe(error);
    else await expect(read).resolves.toBeNull();

    expect(client.readContract).toHaveBeenCalledWith(
      expect.objectContaining({
        address: moduleAddress,
        functionName: 'isRegistered',
        args: [safe],
        blockNumber: 10n,
      }),
    );
  },
);
