import React, { useEffect } from 'react';

import { useQrPaySources } from '@/hooks/useQrPay';
import { useWalletTokens } from '@/hooks/useWalletTokens';
import { qrPayCoins, type QrPaySource } from '@/lib/qrPay';

import type { QrPayConfig } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/lib/mmvkStorage', () => ({
  __esModule: true,
  default: () => ({ setItem: jest.fn(), getItem: () => null, removeItem: jest.fn() }),
}));
jest.mock('@/hooks/useBuyCryptoEntry', () => ({ useBuyCryptoEntry: jest.fn() }));
jest.mock('@/hooks/useCashout', () => ({ useCashoutKycNavigate: jest.fn() }));
jest.mock('@/hooks/useWalletTokens', () => ({ useWalletTokens: jest.fn() }));
jest.mock('@/store/useSendStore', () => ({ useSendStore: jest.fn() }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/utils', () => ({ withRefreshToken: jest.fn() }));
jest.mock('@tanstack/react-query', () => ({
  keepPreviousData: undefined,
  useMutation: jest.fn(),
  useQuery: jest.fn(),
  useQueryClient: jest.fn(),
}));
jest.mock('@/lib/api', () => ({}));
jest.mock('@/lib/pimlico', () => ({ pimlicoClient: jest.fn() }));
jest.mock('permissionless/actions', () => ({ getAccountNonce: jest.fn() }));
jest.mock('@/lib/wagmi', () => ({ publicClient: jest.fn() }));
jest.mock('@/store/useUserStore', () => ({ useUserStore: { getState: () => ({ users: [] }) } }));

const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const BASE_USDT = '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2';
const FUSE_USDC = '0xc6Bc407706B7140EE8Eef2f86F9504651b63e7f9';
const FUSE_USDT = '0x3695Dd1D1D43B794C0B13eb8be8419Eb3ac22bf7';

const chains: QrPayConfig['chains'] = [
  {
    chainId: 8453,
    tokenSymbol: 'USDC',
    tokens: [
      { symbol: 'USDC', address: BASE_USDC, decimals: 6 },
      { symbol: 'USDT', address: BASE_USDT, decimals: 6 },
    ],
  },
  {
    chainId: 122,
    tokenSymbol: 'USDC',
    tokens: [
      { symbol: 'USDC', address: FUSE_USDC, decimals: 6 },
      { symbol: 'USDT', address: FUSE_USDT, decimals: 6 },
    ],
  },
];

const wallet = (tokens: { chainId: number; contractAddress: string; balance: string }[]) =>
  (useWalletTokens as jest.Mock).mockReturnValue({ tokens, isLoading: false });

const render = (config: QrPayConfig['chains'] | undefined): QrPaySource[] => {
  const seen: QrPaySource[][] = [];
  const Probe = () => {
    const sources = useQrPaySources(config);
    useEffect(() => {
      seen.push(sources);
    });
    return null;
  };
  act(() => {
    create(<Probe />);
  });
  return seen[seen.length - 1];
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
});

it('reads each coin’s balance, chain by chain and USDC before USDT', () => {
  wallet([
    { chainId: 8453, contractAddress: BASE_USDT.toLowerCase(), balance: '7000000' },
    { chainId: 122, contractAddress: FUSE_USDC, balance: '2500000' },
    // The same token on another chain isn't this one.
    { chainId: 1, contractAddress: BASE_USDC, balance: '9000000' },
  ]);
  expect(render(chains)).toEqual([
    { chainId: 8453, symbol: 'USDC', tokenAddress: BASE_USDC, balanceWei: 0n },
    { chainId: 8453, symbol: 'USDT', tokenAddress: BASE_USDT, balanceWei: 7_000_000n },
    { chainId: 122, symbol: 'USDC', tokenAddress: FUSE_USDC, balanceWei: 2_500_000n },
    { chainId: 122, symbol: 'USDT', tokenAddress: FUSE_USDT, balanceWei: 0n },
  ]);
});

it('leaves balances unknown while the wallet first loads', () => {
  (useWalletTokens as jest.Mock).mockReturnValue({ tokens: [], isLoading: true });
  expect(render(chains).map(source => source.balanceWei)).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ]);
});

it('knows the same USDC the rest of the app sends', () => {
  const { getUsdcAddress } = jest.requireActual('@/constants/bridge');
  for (const chainId of [8453, 122]) {
    const usdc = qrPayCoins({ chainId, tokenSymbol: 'USDC' })[0];
    expect(usdc.tokenAddress.toLowerCase()).toBe(getUsdcAddress(chainId).toLowerCase());
  }
});
