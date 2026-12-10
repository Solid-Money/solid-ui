import React from 'react';

import { startQrPayFunding, useQrPayFundingReconciler } from '@/hooks/useQrPay';
import { usePendingQrPayFundingStore } from '@/store/usePendingQrPayFundingStore';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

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
jest.mock('@/hooks/useBuyCryptoEntry', () => ({ useBuyCryptoEntry: jest.fn() }));
jest.mock('@/hooks/useCashout', () => ({ useCashoutKycNavigate: jest.fn() }));
jest.mock('@/hooks/useWalletTokens', () => ({ useWalletTokens: jest.fn() }));
jest.mock('@/constants/bridge', () => ({ getUsdcAddress: jest.fn() }));
jest.mock('@/store/useSendStore', () => ({ useSendStore: jest.fn() }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/utils', () => ({
  withRefreshToken: <T,>(call: () => Promise<T>) => call(),
}));
jest.mock('@tanstack/react-query', () => ({
  keepPreviousData: undefined,
  useMutation: jest.fn(),
  useQuery: jest.fn(),
  useQueryClient: () => ({ setQueryData: mockSetQueryData }),
}));

const mockSetQueryData = jest.fn();
const mockSubmit = jest.fn();
jest.mock('@/lib/api', () => ({
  createQrPayment: jest.fn(),
  decodeQrPayCode: jest.fn(),
  getQrPayConfig: jest.fn(),
  getQrPayment: jest.fn(),
  getQrPayQuote: jest.fn(),
  submitQrPayFunding: (...args: unknown[]) => mockSubmit(...args),
}));
jest.mock('@/lib/pimlico', () => ({
  pimlicoClient: () => ({ getUserOperationReceipt: jest.fn() }),
}));
jest.mock('permissionless/actions', () => ({ getAccountNonce: async () => 8n }));
jest.mock('@/lib/wagmi', () => ({
  publicClient: () => ({ getBlockNumber: async () => 1000n, getContractEvents: jest.fn() }),
}));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: { getState: () => ({ users: [{ userId: 'user-1', selected: true }] }) },
}));

const SAFE = '0x1111111111111111111111111111111111111111';
const TX_HASH = `0x${'ab'.repeat(32)}`;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  usePendingQrPayFundingStore.setState({ fundings: {}, settled: {} });
});

it('keeps what it reports in the background until the next payment shows it', async () => {
  // A transfer whose report never landed, left after Review was closed.
  usePendingQrPayFundingStore.getState().remember({
    paymentId: 'pay-1',
    userId: 'user-1',
    chainId: 8453,
    sender: SAFE,
    nonce: '7',
    block: '1000',
    txHash: TX_HASH,
    sentAt: Date.now(),
  });
  const funded = { paymentId: 'pay-1', phase: 'funded', merchantName: 'Warung Bu Sri' };
  mockSubmit.mockResolvedValue(funded);

  const Probe = () => {
    useQrPayFundingReconciler('user-1');
    return null;
  };
  let root: any;
  await act(async () => {
    root = create(<Probe />);
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  await act(async () => root.unmount());

  // Reported, and the pending record gone…
  expect(mockSubmit).toHaveBeenCalledWith('pay-1', TX_HASH);
  expect(usePendingQrPayFundingStore.getState().fundings['pay-1']).toBeUndefined();

  // …but the code scanned again finds it, to show before anything is sent.
  await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual(
    expect.objectContaining({ kind: 'ready', paid: [funded] }),
  );
  // Until it has been shown.
  usePendingQrPayFundingStore.getState().dismissSettled('pay-1');
  await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual(
    expect.objectContaining({ kind: 'ready', paid: [] }),
  );
});
