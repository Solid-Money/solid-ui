import React from 'react';

import { cashToken } from '@/components/Assets/__tests__/fixtures';
import { usePortfolio } from '@/hooks/usePortfolio';
import { ADDRESSES } from '@/lib/config';
import { getPortfolioGaps, resetPortfolioHealth } from '@/lib/portfolioHealth';
import { refreshAccountQueries } from '@/lib/refreshAccountQueries';
import { CardProvider, VaultType } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');
const mockCustodyHook = jest.fn();
const mockQueryOptions = new Map<string, { enabled?: boolean }>();
let mockUser: any;
let mockWallet: any;
let mockSavings: any;
let mockCustody: any;
let mockRegistration: any;
let mockCard: any;
let mockCardStatus: any;
let mockProvider: string;
/** The price queries (by key) whose last read failed; they keep their cached price. */
let mockPriceErrors: Set<string>;
/** EURC's USD price, as the `eurcPriceUsd` query returns it; undefined when the lookup failed. */
let mockEurcPrice: string | undefined;
let mockPending: { withdrawals: any[]; totalUsd: number };
let model: ReturnType<typeof usePortfolio>;
let root: any;
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ refetchQueries: () => Promise.resolve() }),
  useQuery: (options: { queryKey: unknown[]; enabled?: boolean }) => {
    const key = String(options.queryKey[0]);
    mockQueryOptions.set(key, options);
    return key === 'btcPriceUsd'
      ? { data: '90000', isLoading: false, isError: mockPriceErrors.has(key) }
      : key === 'eurcPriceUsd'
        ? { data: mockEurcPrice, isLoading: false, isError: mockPriceErrors.has(key) }
        : { data: undefined, isLoading: false, isError: false };
  },
}));
jest.mock('@/constants/spendModuleDeployments', () => ({
  BASE_SPEND_DEPLOYMENT: { moduleAddress: '0x4444444444444444444444444444444444444444' },
}));
const BASE_MODULE = '0x4444444444444444444444444444444444444444';
const SOEURC = ADDRESSES.base.soEurcVault;
jest.mock('@/hooks/useUser', () => ({ __esModule: true, default: () => ({ user: mockUser }) }));
jest.mock('@/hooks/useWalletTokens', () => ({ useWalletTokens: () => mockWallet }));
jest.mock('@/hooks/useTotalSavingsUSD', () => ({ useTotalSavingsUSD: () => mockSavings }));
let mockMembership: any;
jest.mock('@/hooks/useTierMembership', () => ({ useTierMembership: () => mockMembership }));
jest.mock('@/hooks/useCardSpendRegistration', () => ({
  useCardSpendRegistration: () => mockRegistration,
}));
jest.mock('@/lib/config', () => {
  const actual = jest.requireActual('@/lib/config');
  return {
    ...actual,
    ADDRESSES: {
      ...actual.ADDRESSES,
      fuse: {
        ...actual.ADDRESSES.fuse,
        cashModuleV2: '0x3333333333333333333333333333333333333333',
        retiredCashModulesV2: ['0x5555555555555555555555555555555555555555'],
      },
    },
  };
});
jest.mock('@/hooks/usePortfolioCustody', () => ({
  usePortfolioCustody: (args: any) => {
    mockCustodyHook(args);
    return mockCustody;
  },
}));
jest.mock('@/hooks/useCardStatus', () => ({ useCardStatus: () => mockCardStatus }));
jest.mock('@/hooks/useCardDetails', () => ({ useCardDetails: () => mockCard }));
jest.mock('@/hooks/useCardProvider', () => ({
  useCardProvider: () => ({ provider: mockProvider }),
}));
jest.mock('@/hooks/useNativePriceUsd', () => ({
  useNativePriceQuery: (chain: number, key: string) => ({
    data: chain === 122 ? '0.012' : '4000',
    isLoading: false,
    isError: mockPriceErrors.has(key),
  }),
}));
jest.mock('@/hooks/useAnalytics', () => ({
  useMaxAPY: () => ({ maxAPY: 4.5, isAPYsLoading: false }),
  useMaxAPYs: () => ({}),
}));
jest.mock('@/hooks/useStockVaultHoldings', () => ({
  useStockVaultHoldings: () => ({ data: undefined }),
}));
jest.mock('@/lib/utils', () => ({ hasCard: (status: any) => !!status?.active }));
jest.mock('@/lib/refreshAccountQueries', () => ({ refreshAccountQueries: jest.fn() }));
jest.mock('@/hooks/useBaseWithdrawRequests', () => ({
  usePendingBaseWithdrawals: () => mockPending,
}));
function Probe() {
  const value = usePortfolio();
  React.useEffect(() => {
    model = value;
  }, [value]);
  return null;
}

beforeEach(() => {
  mockUser = { userId: 'account-a', safeAddress: '0xAAAA' };
  mockMembership = {
    data: { lock: { lockAddress: 'pinned-lock', nextUnlockAt: null } },
    isLoading: false,
    isError: false,
  };
  mockProvider = CardProvider.WIREX;
  mockPriceErrors = new Set();
  mockEurcPrice = '1.16';
  mockPending = { withdrawals: [], totalUsd: 0 };
  mockRegistration = {
    position: {},
    registration: { moduleAddress: 'credit-module' },
    isLoading: false,
  };
  mockCardStatus = { data: { active: true }, isLoading: false, isError: false };
  mockCard = {
    data: { balances: { available: { amount: '9999' } } },
    isLoading: false,
    isError: false,
  };
  mockWallet = {
    tokens: [
      cashToken('USDC', '180', 1),
      cashToken('ETH', '0.0091', 4000),
      cashToken('FUSE', '1000', 0.012, 122),
    ],
    error: null,
    failedChainIds: [],
    isLoading: false,
  };
  mockSavings = {
    valuesByVault: {
      [VaultType.USDC]: 2000,
      [VaultType.FUSE]: 0,
      [VaultType.ETH]: 310,
      [VaultType.BTC]: 0,
    },
    exactValuesByVault: {
      [VaultType.USDC]: 2000,
      [VaultType.FUSE]: 0,
      [VaultType.ETH]: 310,
      [VaultType.BTC]: 0,
    },
    exactGapsByVault: {},
    eurValue: 0,
    eurShares: 0,
    isEurLoading: false,
    isEurError: false,
    isEurRateLoading: false,
    isEurRateError: false,
    isLoading: false,
    isError: false,
  };
  mockCustody = {
    locked: { data: 10000, isLoading: false, isError: false },
    credit: {
      data: {
        debtUsd: 350,
        debtUsdByChain: { 122: 350 },
        collateral: [
          { ...cashToken('soUSD', '560', 1, 122), contractAddress: ADDRESSES.fuse.vault },
        ],
      },
      isLoading: false,
      isError: false,
    },
  };
  act(() => {
    root = create(<Probe />);
  });
});
afterEach(() => {
  act(() => root.unmount());
  resetPortfolioHealth();
  jest.clearAllMocks();
});

it('reconciles wallet, yield, tier lock and escrow once, excluding Wirex spending power', () => {
  expect(model.earnTotal).toBeCloseTo(2870);
  expect(model.cashTotal).toBeCloseTo(228.4);
  expect(model.lockedTotal).toBe(120);
  expect(model.totalAssets).toBeCloseTo(3218.4);
  expect(model.netBalance).toBeCloseTo(2868.4);
  expect(model.hasCardBalance).toBe(false);
  expect(model.isError).toBe(false);
  expect(model.gaps).toEqual([]);
});
it('includes a separately funded Rain card even before activation', () => {
  mockProvider = CardProvider.RAIN;
  mockCardStatus = { ...mockCardStatus, data: { active: false } };
  mockCard.data.balances.available.amount = '100';
  act(() => root.update(<Probe />));
  expect(model.hasCardBalance).toBe(true);
  expect(model.totalAssets).toBeCloseTo(3318.4);
});
it('waits for an inactive Rain card balance, then shows the rest flagged incomplete', () => {
  mockProvider = CardProvider.RAIN;
  mockCardStatus = { ...mockCardStatus, data: { active: false } };
  mockCard = { data: undefined, isLoading: true, isError: false };
  act(() => root.update(<Probe />));
  expect(model.isLoading).toBe(true);
  mockCard = { data: undefined, isLoading: false, isError: true };
  act(() => root.update(<Probe />));
  expect(model.totalAssets).toBeCloseTo(3218.4);
  expect(model.isComplete).toBe(false);
  expect(model.isError).toBe(true);
});
it('keeps the loaded networks when one network fails, flagged incomplete', () => {
  mockWallet = { ...mockWallet, failedChainIds: [56] };
  act(() => root.update(<Probe />));
  expect(model.cashTotal).toBeCloseTo(228.4);
  expect(model.totalAssets).toBeCloseTo(3218.4);
  expect(model.isComplete).toBe(false);
  expect(model.isError).toBe(true);
  expect(model.gaps).toEqual(['wallet.chain.56']);
  // What developers see in the next timing sample.
  expect(getPortfolioGaps()).toEqual(['wallet.chain.56']);
});
it('does not let one unpriced token blank the balance', () => {
  mockWallet = {
    ...mockWallet,
    tokens: [
      ...mockWallet.tokens,
      { ...cashToken('AIRDROP', '5000', 0), contractAddress: '0x9'.padEnd(42, '9') },
    ],
  };
  act(() => root.update(<Probe />));
  expect(model.cashTotal).toBeCloseTo(228.4);
  expect(model.unpricedCashCount).toBe(1);
  expect(model.netBalance).toBeCloseTo(2868.4);
  expect(model.isError).toBe(true);
  expect(model.gaps).toEqual(['unpriced.AIRDROP']);
});
it('reports failed custody reads as missing, not zero, and keeps everything else', () => {
  mockCustody = {
    locked: { data: undefined, isLoading: false, isError: true },
    credit: { data: undefined, isLoading: false, isError: true },
  };
  act(() => root.update(<Probe />));
  expect(model.lockedTotal).toBeUndefined();
  expect(model.debt).toBeUndefined();
  expect(model.earnTotal).toBeCloseTo(2310);
  expect(model.totalAssets).toBeCloseTo(2538.4);
  expect(model.isComplete).toBe(false);
  expect(model.isError).toBe(true);
  expect(model.gaps).toEqual(['credit', 'lock']);
});
it('still reads credit custody when the tier-membership API fails', () => {
  mockMembership = { data: undefined, isLoading: false, isError: true };
  act(() => root.update(<Probe />));
  expect(mockCustodyHook).toHaveBeenLastCalledWith(
    expect.objectContaining({ lockAddress: undefined, creditModules: expect.any(Array) }),
  );
  expect(model.debt).toBe(350);
  expect(model.isError).toBe(true);
  expect(model.gaps).toEqual(['membership']);
});
it('flags stale locked FUSE prices when the price refresh fails', () => {
  mockPriceErrors = new Set(['fusePriceUsd']);
  act(() => root.update(<Probe />));
  expect(model.isError).toBe(true);
  expect(model.gaps).toEqual(['price.fuse']);
});
it('flags savings valued at a cached price whose refresh failed, for the vaults held', () => {
  mockSavings = {
    ...mockSavings,
    exactValuesByVault: { ...mockSavings.exactValuesByVault, [VaultType.BTC]: 900 },
  };
  mockPriceErrors = new Set(['ethPriceUsd', 'btcPriceUsd']);
  act(() => root.update(<Probe />));
  // The cached figures stay on screen...
  expect(model.earnTotal).toBeCloseTo(3770);
  // ...flagged, so the failed reads are retried quietly and reported.
  expect(model.isError).toBe(true);
  expect(model.gaps).toEqual(['savings.btc.price', 'savings.eth.price']);

  // A vault with nothing in it does not care about its price.
  mockSavings = {
    ...mockSavings,
    exactValuesByVault: { ...mockSavings.exactValuesByVault, [VaultType.BTC]: 0 },
  };
  act(() => root.update(<Probe />));
  expect(model.gaps).toEqual(['savings.eth.price']);

  // The gap clears once the price reads again.
  mockPriceErrors = new Set();
  act(() => root.update(<Probe />));
  expect(model.isError).toBe(false);
  expect(model.gaps).toEqual([]);
});
it('names the savings part that is missing, down to a missing price', () => {
  mockSavings = {
    ...mockSavings,
    exactValuesByVault: { ...mockSavings.exactValuesByVault, [VaultType.ETH]: undefined },
    exactGapsByVault: { [VaultType.ETH]: 'price' },
  };
  act(() => root.update(<Probe />));
  expect(model.earnTotal).toBeCloseTo(2560);
  expect(model.isError).toBe(true);
  expect(model.gaps).toEqual(['savings.eth.price']);
});
it('keeps custody independent of a failed registration read and includes retired credit modules', () => {
  mockRegistration = {
    position: null,
    registration: null,
    isLoading: false,
    readError: new Error('Registration unavailable'),
  };
  act(() => root.update(<Probe />));
  expect(mockCustodyHook).toHaveBeenLastCalledWith(
    expect.objectContaining({
      creditModules: [
        { chainId: 122, address: ADDRESSES.fuse.cashModuleV2 },
        ...ADDRESSES.fuse.retiredCashModulesV2.map(address => ({ chainId: 122, address })),
        { chainId: 8453, address: BASE_MODULE },
      ],
    }),
  );
  expect(model.totalAssets).toBeCloseTo(3218.4);
  expect(model.debt).toBe(350);
  expect(model.isError).toBe(true);
  expect(model.gaps).toEqual(['credit.details']);
});
it('subtracts debt owed to the Base card module and counts soEURC, escrowed too, in the totals', () => {
  mockSavings = { ...mockSavings, eurValue: 100, eurShares: 98, eurRate: 1.02 };
  mockCustody = {
    ...mockCustody,
    credit: {
      data: {
        debtUsd: 350 + 1465.65,
        debtUsdByChain: { 122: 350, 8453: 1465.65 },
        collateral: [
          ...mockCustody.credit.data.collateral,
          {
            ...cashToken('soEUR', '1483', 1.0992, 8453),
            commonId: undefined,
            contractAddress: SOEURC,
          },
        ],
      },
      isLoading: false,
      isError: false,
    },
  };
  act(() => root.update(<Probe />));
  expect(model.debt).toBeCloseTo(1815.65);
  // soEURC, in the wallet and escrowed, counts at EURC's USD price; the Base debt comes off it.
  const eurUsd = (100 + 1483 * 1.02) * 1.16;
  expect(model.totalAssets).toBeCloseTo(3218.4 + eurUsd);
  expect(model.netBalance).toBeCloseTo(3218.4 + eurUsd - 1815.65);
  expect(model.earnTotal).toBeCloseTo(2870 + eurUsd);
  expect(model.eurYield).toMatchObject({
    shareAmount: 98 + 1483,
    escrowedShareAmount: 1483,
    backsCredit: true,
  });
  expect(model.eurYield!.valueEur).toBeCloseTo(100 + 1483 * 1.02);
  expect(model.eurYield!.valueUsdEstimate).toBeCloseTo(eurUsd);
  expect(model.isError).toBe(false);
});
it('flags the total when soEURC cannot be valued in dollars, never counting it at $0', () => {
  mockSavings = { ...mockSavings, eurValue: 100, eurShares: 98, eurRate: 1.02 };
  act(() => root.update(<Probe />));
  expect(model.totalAssets).toBeCloseTo(3218.4 + 116);

  mockEurcPrice = undefined;
  act(() => root.update(<Probe />));
  expect(model.totalAssets).toBeCloseTo(3218.4);
  expect(model.eurYield?.valueUsdEstimate).toBeUndefined();
  expect(model.isComplete).toBe(false);
  expect(model.gaps).toEqual(['price.eurc']);
});
it('flags the total when the soEURC balance read failed', () => {
  mockSavings = { ...mockSavings, isEurError: true };
  act(() => root.update(<Probe />));
  expect(model.isError).toBe(true);
  expect(model.isComplete).toBe(false);
  expect(model.gaps).toEqual(['savings.eur']);
});
it('never counts escrowed soEURC in dollars at a guessed rate', () => {
  mockSavings = { ...mockSavings, eurRate: undefined };
  mockCustody = {
    ...mockCustody,
    credit: {
      ...mockCustody.credit,
      data: {
        ...mockCustody.credit.data,
        collateral: [
          {
            ...cashToken('soEUR', '1000', 1.0992, 8453),
            commonId: undefined,
            contractAddress: SOEURC,
          },
        ],
      },
    },
  };
  act(() => root.update(<Probe />));
  // The euro figure still reads 1:1; the dollar total leaves it out and says so.
  expect(model.eurYield?.valueEur).toBe(1000);
  expect(model.eurYield?.valueUsdEstimate).toBeUndefined();
  expect(model.isComplete).toBe(false);
  expect(model.gaps).toEqual(['savings.eur.rate']);

  // Still loading the rate: the portfolio waits rather than reporting a gap.
  mockSavings = { ...mockSavings, isEurRateLoading: true };
  act(() => root.update(<Probe />));
  expect(model.isLoading).toBe(true);
});
it('reads the EURC price for EUR Yield held only as credit collateral', () => {
  mockSavings = { ...mockSavings, eurValue: 0, eurShares: 0, eurRate: 1.02 };
  act(() => root.update(<Probe />));
  expect(mockQueryOptions.get('eurcPriceUsd')?.enabled).toBe(false);

  mockCustody = {
    ...mockCustody,
    credit: {
      ...mockCustody.credit,
      data: {
        ...mockCustody.credit.data,
        collateral: [
          {
            ...cashToken('soEUR', '10', 1.0992, 8453),
            commonId: undefined,
            contractAddress: SOEURC,
          },
        ],
      },
    },
  };
  act(() => root.update(<Probe />));
  expect(mockQueryOptions.get('eurcPriceUsd')?.enabled).toBe(true);
  expect(model.eurYield).toMatchObject({ escrowedShareAmount: 10, backsCredit: true });
});
it('adds escrowed soEURC exactly, across modules and decimals', () => {
  const soEur = (balance: string, decimals: number) => ({
    ...cashToken('soEUR', '0', 1.0992, 8453),
    commonId: undefined,
    contractAddress: SOEURC,
    contractDecimals: decimals,
    balance,
  });
  mockSavings = { ...mockSavings, eurValue: 0, eurShares: 0, eurRate: 1 };
  mockCustody = {
    ...mockCustody,
    credit: {
      ...mockCustody.credit,
      data: {
        ...mockCustody.credit.data,
        // 0.1 + 0.2 as floats is 0.30000000000000004; in token units it is exactly 0.3.
        collateral: [soEur('100000', 6), soEur('200000000000000000', 18)],
      },
    },
  };
  act(() => root.update(<Probe />));
  expect(model.eurYield?.escrowedShareAmount).toBe(0.3);

  // Valued in fixed point at the rate's own 6 decimals: 0.3 × 1.000001 is exactly 0.3000003.
  mockSavings = { ...mockSavings, eurRate: 1.000001 };
  act(() => root.update(<Probe />));
  expect(model.eurYield?.valueEur).toBe(0.3000003);
});
it('keeps the last custody figures but flags them when their refetch fails', () => {
  mockCustody = {
    locked: { ...mockCustody.locked, isError: true },
    credit: { ...mockCustody.credit, isError: true },
  };
  act(() => root.update(<Probe />));
  expect(model.debt).toBe(350);
  expect(model.lockedTotal).toBe(120);
  expect(model.isError).toBe(true);
  expect(model.gaps).toEqual(['credit', 'lock']);
});
it('does not ask the Fuse registration to describe a debt owed only on Base', () => {
  mockRegistration = { position: null, registration: null, isLoading: false };
  mockCustody = {
    ...mockCustody,
    credit: {
      data: { debtUsd: 500, debtUsdByChain: { 8453: 500 }, collateral: [] },
      isLoading: false,
      isError: false,
    },
  };
  act(() => root.update(<Probe />));
  expect(model.debt).toBe(500);
  expect(model.gaps).not.toContain('credit.details');
});
it('reads custody for the selected account and the membership pinned lock contract', () => {
  expect(mockCustodyHook).toHaveBeenLastCalledWith(
    expect.objectContaining({
      userId: 'account-a',
      safeAddress: '0xAAAA',
      lockAddress: 'pinned-lock',
    }),
  );
  mockUser = { userId: 'account-b', safeAddress: '0xBBBB' };
  mockCustody = {
    locked: { data: undefined, isLoading: true },
    credit: { data: undefined, isLoading: true },
  };
  act(() => root.update(<Probe />));
  expect(mockCustodyHook).toHaveBeenLastCalledWith(
    expect.objectContaining({ userId: 'account-b', safeAddress: '0xBBBB' }),
  );
  expect(model.isLoading).toBe(true);
});

it('counts a withdrawal waiting in the queue, which neither savings nor the wallet holds', () => {
  mockPending = {
    withdrawals: [{ clientTxId: 'w1', amountUsd: 11.995193, timestamp: '1792680523' }],
    totalUsd: 11.995193,
  };
  act(() => root.update(<Probe />));
  expect(model.withdrawingTotal).toBeCloseTo(11.995193);
  expect(model.pendingWithdrawals).toHaveLength(1);
  expect(model.totalAssets).toBeCloseTo(3218.4 + 11.995193);
  expect(model.netBalance).toBeCloseTo(2868.4 + 11.995193);
});

it('flags the balance incomplete when a queued withdrawal pays out an unknown amount', () => {
  mockPending = {
    withdrawals: [
      { clientTxId: 'w1', amountUsd: 12, timestamp: '2' },
      { clientTxId: 'w2', amountUsd: undefined, timestamp: '1' },
    ],
    totalUsd: 12,
  };
  act(() => root.update(<Probe />));
  expect(model.totalAssets).toBeCloseTo(3218.4 + 12);
  expect(model.isComplete).toBe(false);
  expect(model.isError).toBe(true);
});

it('re-reads the wallet once a withdrawal leaves the queue, and not before', () => {
  mockPending = {
    withdrawals: [{ clientTxId: 'w1', amountUsd: 12, timestamp: '1' }],
    totalUsd: 12,
  };
  act(() => root.update(<Probe />));
  expect(refreshAccountQueries).not.toHaveBeenCalled();

  mockPending = { withdrawals: [], totalUsd: 0 };
  act(() => root.update(<Probe />));
  expect(refreshAccountQueries).toHaveBeenCalledTimes(1);
  expect(refreshAccountQueries).toHaveBeenCalledWith(expect.anything(), 'account-a', '0xAAAA');
});

it('re-reads the wallet when one withdrawal pays out as another is queued', () => {
  mockPending = {
    withdrawals: [{ clientTxId: 'w1', amountUsd: 12, timestamp: '1' }],
    totalUsd: 12,
  };
  act(() => root.update(<Probe />));
  mockPending = {
    withdrawals: [{ clientTxId: 'w2', amountUsd: 5, timestamp: '2' }],
    totalUsd: 5,
  };
  act(() => root.update(<Probe />));
  expect(refreshAccountQueries).toHaveBeenCalledTimes(1);
});
