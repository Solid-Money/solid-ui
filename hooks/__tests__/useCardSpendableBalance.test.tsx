import React from 'react';

import { EURC_TOKENS } from '@/constants/bridge';
import { BASE_SPEND_DEPLOYMENT } from '@/constants/spendModuleDeployments';
import { useCardSpendableBalanceUSD } from '@/hooks/useCardSpendableBalance';
import { ADDRESSES } from '@/lib/config';
import { TokenBalance, TokenType } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');

const chainId = BASE_SPEND_DEPLOYMENT.chainId;
const soEurAddress = ADDRESSES.base.soEurcVault;
const eurcAddress = BASE_SPEND_DEPLOYMENT.spendTokenAddress ?? EURC_TOKENS[chainId].address;
const mockDeployment = {
  chainId,
  available: true,
  enabled: true,
  spendTokens: [soEurAddress, eurcAddress],
};
let mockTokens: TokenBalance[];
let mockCardDetailsError: boolean;
let mockDeployments: any;
let mockBalanceRead: { error: string | null; isUnavailable: boolean; unreadChainIds?: number[] };

jest.mock('@/lib/wagmi', () => ({}));
jest.mock('@/hooks/useBalances', () => ({
  useBalances: () => ({ tokens: mockTokens, isLoading: false, ...mockBalanceRead }),
}));
jest.mock('@/hooks/useEuroSpendEnablement', () => ({
  useCardSpendDeployments: () => mockDeployments,
}));
jest.mock('@/hooks/useSpendOrder', () => ({ useSpendOrder: () => ({ excluded: [] }) }));
jest.mock('@/hooks/useVaultExchangeRate', () => ({
  useVaultExchangeRate: () => ({ data: 1.2, isPending: false, isError: false }),
}));
jest.mock('@/hooks/useMainCurrency', () => ({
  useMainCurrency: () => ({ isLoading: false, isError: mockCardDetailsError }),
}));

const holding = (ticker: string, address: string, quoteRate: number): TokenBalance => ({
  contractTickerSymbol: ticker,
  contractName: ticker,
  contractAddress: address,
  balance: '1000000',
  contractDecimals: 6,
  quoteRate,
  type: TokenType.ERC20,
  chainId,
});

const readBalance = () => {
  let result: ReturnType<typeof useCardSpendableBalanceUSD> | undefined;
  const Probe = () => {
    const balance = useCardSpendableBalanceUSD();
    React.useEffect(() => {
      result = balance;
    }, [balance]);
    return null;
  };
  let root: ReturnType<typeof create>;
  act(() => {
    root = create(<Probe />);
  });
  act(() => root.unmount());
  return result;
};

beforeEach(() => {
  mockTokens = [holding('soEUR', soEurAddress, 0)];
  mockCardDetailsError = true;
  mockBalanceRead = { error: null, isUnavailable: false };
  mockDeployments = { data: { deployments: [mockDeployment] }, isPending: false, isError: false };
});

it('reports unavailable when card details fail and leave held soEUR unpriced', () => {
  expect(readBalance()).toMatchObject({ isLoading: false, isError: true });
});

it('uses a Base EURC quote even when card details fail', () => {
  mockTokens.push(holding('EURC', eurcAddress, 1));
  expect(readBalance()).toMatchObject({ data: 2.2, isError: false });
});

it('keeps a successful card details read without a euro rate distinct from a failed read', () => {
  mockCardDetailsError = false;
  expect(readBalance()).toMatchObject({ isError: false });
});

describe('countsBase', () => {
  it('is true when the card spends an asset held on Base', () => {
    expect(readBalance()).toMatchObject({ countsBase: true });
  });

  it('is false when the card spends nothing on Base', () => {
    mockDeployments = { data: { deployments: [] }, isPending: false, isError: false };
    expect(readBalance()).toMatchObject({ baseUsd: 0, countsBase: false });
  });

  it('is true when the list that would say so failed', () => {
    mockDeployments = { data: undefined, isPending: false, isError: true };
    expect(readBalance()).toMatchObject({ countsBase: true, isError: true });
  });
});

describe('isBalanceUnavailable', () => {
  it('is true when the balances failed with nothing cached', () => {
    mockTokens = [];
    mockBalanceRead = { error: 'Network request failed', isUnavailable: true };
    expect(readBalance()).toMatchObject({ data: 0, isError: true, isBalanceUnavailable: true });
  });

  it('is false when a refresh failed and the cached balances stand', () => {
    mockTokens.push(holding('EURC', eurcAddress, 1));
    mockBalanceRead = { error: 'Network request failed', isUnavailable: false };
    expect(readBalance()).toMatchObject({ data: 2.2, isError: true, isBalanceUnavailable: false });
  });

  it('is true when a chain the card spends from failed with nothing carried over', () => {
    mockTokens = [];
    mockBalanceRead = { error: null, isUnavailable: false, unreadChainIds: [chainId] };
    expect(readBalance()).toMatchObject({ data: 0, isBalanceUnavailable: true });
  });

  it('is false when only a chain the card does not spend from failed', () => {
    mockTokens.push(holding('EURC', eurcAddress, 1));
    mockBalanceRead = { error: null, isUnavailable: false, unreadChainIds: [137] };
    expect(readBalance()).toMatchObject({ data: 2.2, isBalanceUnavailable: false });
  });

  it('is true when held soEUR has no usable price', () => {
    expect(readBalance()).toMatchObject({ isLoading: false, isBalanceUnavailable: true });
  });

  it('is false when held soEUR is priced', () => {
    mockTokens.push(holding('EURC', eurcAddress, 1));
    expect(readBalance()).toMatchObject({ isBalanceUnavailable: false });
  });
});
