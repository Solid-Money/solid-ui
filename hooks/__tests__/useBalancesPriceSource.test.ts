import { getBalance } from 'viem/actions';

import { tokenBalancesQueryOptions } from '@/hooks/useBalances';
import {
  fetchCoinPricesById,
  fetchTokenList,
  fetchTokenPricesByAddress,
  fetchTokenPriceUsd,
} from '@/lib/api';
import { fetchTokenBalancesWithFallback } from '@/lib/data-source';
import { hasCoinGeckoPrice } from '@/lib/priceAttribution';
import { TokenType } from '@/lib/types';

const SAFE = '0x1111111111111111111111111111111111111111';
const USDT = '0xc2132d05d31c914a87c6611c10748aeb04b58e8f';
const RARE = '0x2222222222222222222222222222222222222222';
const POLYGON = 137;

// The real modules reach native storage; only these pure checks are read here.
jest.mock('@/lib/utils', () => ({
  isSoETHToken: () => false,
  isSoEURCToken: () => false,
  isSoFUSEToken: () => false,
  isSoUSDToken: () => false,
  isWalletCardExcludedToken: () => false,
}));
jest.mock('@/constants/walletDepositTokens', () => ({
  isWalletDepositContract: () => false,
}));
jest.mock('@/hooks/useUser', () => ({ __esModule: true, default: () => ({ user: undefined }) }));
jest.mock('@/lib/data-source', () => ({ fetchTokenBalancesWithFallback: jest.fn() }));
jest.mock('@/lib/api', () => ({
  fetchCoinPricesById: jest.fn(),
  fetchTokenList: jest.fn(),
  fetchTokenPricesByAddress: jest.fn(),
  fetchTokenPricesBySymbol: jest.fn().mockResolvedValue({}),
  fetchTokenPriceUsd: jest.fn(),
}));
jest.mock('@/lib/wagmi', () => ({ publicClient: jest.fn(() => ({})) }));
jest.mock('@/constants/tokens', () => ({
  NATIVE_COINGECKO_TOKENS: { 1: 'ethereum', 137: 'polygon-ecosystem-token' },
  NATIVE_TOKENS: { 1: 'ETH', 137: 'POL' },
}));
jest.mock('viem/actions', () => ({
  getBalance: jest.fn(),
  readContract: jest.fn().mockResolvedValue(0n),
}));

const erc20 = (address: string, symbol: string) => ({
  token: { address, symbol, name: symbol, decimals: '6', type: TokenType.ERC20 },
  value: '1000000',
});

const listed = (address: string, symbol: string, tokenId: string) => ({
  address,
  symbol,
  chainId: POLYGON,
  tokenId,
});

const readBalances = async () => {
  const { queryKey, queryFn } = tokenBalancesQueryOptions(SAFE);
  const result = await queryFn({ queryKey, client: { getQueryData: () => undefined } } as any);
  return result.tokens;
};

/**
 * CoinGecko's attribution is owed only where a price shown is CoinGecko's, so each
 * wallet row says when its price is: most are Alchemy's and say nothing.
 */
describe('the price source on wallet balances', () => {
  beforeEach(() => {
    (fetchTokenBalancesWithFallback as jest.Mock).mockImplementation(async (chainId: number) =>
      chainId === POLYGON ? [erc20(USDT, 'USDT'), erc20(RARE, 'RARE')] : [],
    );
    (fetchTokenList as jest.Mock).mockResolvedValue([
      listed(USDT, 'USDT', 'tether'),
      listed(RARE, 'RARE', 'rare-coin'),
    ]);
    (getBalance as jest.Mock).mockResolvedValue(0n);
    (fetchTokenPriceUsd as jest.Mock).mockResolvedValue(undefined);
    (fetchCoinPricesById as jest.Mock).mockResolvedValue({});
    (fetchTokenPricesByAddress as jest.Mock).mockResolvedValue({});
  });

  it('leaves a token priced by Alchemy unmarked, though CoinGecko answered too', async () => {
    (fetchTokenPricesByAddress as jest.Mock).mockResolvedValue({
      [`${POLYGON}:${USDT}`]: 0.9993,
      [`${POLYGON}:${RARE}`]: 2,
    });
    (fetchCoinPricesById as jest.Mock).mockResolvedValue({ tether: 1.0001, 'rare-coin': 2.1 });

    const tokens = await readBalances();

    expect(tokens.map(t => [t.contractTickerSymbol, t.quoteRate, t.priceSource])).toEqual([
      ['USDT', 0.9993, undefined],
      ['RARE', 2, undefined],
    ]);
    expect(hasCoinGeckoPrice(tokens)).toBe(false);
  });

  it('marks only the token whose price fell back to CoinGecko', async () => {
    (fetchTokenPricesByAddress as jest.Mock).mockResolvedValue({ [`${POLYGON}:${USDT}`]: 0.9993 });
    (fetchCoinPricesById as jest.Mock).mockResolvedValue({ 'rare-coin': 2.1 });

    const tokens = await readBalances();

    expect(tokens.map(t => [t.contractTickerSymbol, t.quoteRate, t.priceSource])).toEqual([
      ['USDT', 0.9993, undefined],
      ['RARE', 2.1, 'coingecko'],
    ]);
    expect(hasCoinGeckoPrice(tokens)).toBe(true);
  });

  it('marks a native coin priced by the CoinGecko fallback, not one priced by Alchemy', async () => {
    (fetchTokenBalancesWithFallback as jest.Mock).mockResolvedValue([]);
    (getBalance as jest.Mock).mockResolvedValue(10n ** 18n);
    // Alchemy knows ETH but not POL.
    (fetchTokenPriceUsd as jest.Mock).mockImplementation(async (symbol: string) =>
      symbol === 'ETH' ? '3000' : undefined,
    );
    (fetchCoinPricesById as jest.Mock).mockResolvedValue({ 'polygon-ecosystem-token': 0.5 });

    const tokens = await readBalances();
    const source = (chainId: number) => tokens.find(t => t.chainId === chainId)?.priceSource;

    expect(tokens.find(t => t.chainId === 1)?.quoteRate).toBe(3000);
    expect(source(1)).toBeUndefined();
    expect(tokens.find(t => t.chainId === POLYGON)?.quoteRate).toBe(0.5);
    expect(source(POLYGON)).toBe('coingecko');
  });
});
