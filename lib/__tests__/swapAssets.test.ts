import { WNATIVE } from '@cryptoalgebra/fuse-sdk';
import { zeroAddress } from 'viem';

import { STOCK_VAULTS } from '@/constants/stockVaults';
import { isSwapPairOpen, SWAP_LIST } from '@/constants/swapChains';
import { PRODUCTION_VAULT_ADDRESSES } from '@/lib/config';
import {
  assetDisplayName,
  getAssetRows,
  matchesSwapAsset,
  payAssetRows,
  SwapAssetRow,
  swapFeeFootnote,
} from '@/lib/swapAssets';
import { SwapAssetWithBalance } from '@/lib/types/lifi-swap';

/** The stock tokens on Base, last in "You get" (AAPLc…). */
const STOCKS = STOCK_VAULTS.map(stock => stock.stockToken.symbol);
const NETWORK_CRYPTO = [
  'ETH',
  'WETH',
  'cbBTC',
  'WBTC',
  'AAVE',
  'ENA',
  'SOL',
  'UNI',
  'BNB',
  'ARB',
  'NEAR',
  'PAXG',
  'WLD',
  'ZEC',
];
const FUSE = 122;
const BASE = 8453;
const ETHEREUM = 1;
const BSC = 56;
const ARBITRUM = 42161;
const POLYGON = 137;

/** The row a symbol joins on the swap list, where that isn't the symbol itself. */
const LIST_NAME: Record<string, string> = {
  USDCe: 'USDC',
  soUSD: 'USD Yield',
  soEUR: 'EUR Yield',
  soFUSE: 'FUSE Yield',
};

let next = 1;
const fresh = () => `0x${(next++).toString(16).padStart(40, '0')}` as `0x${string}`;
const listedAt = (symbol: string, chainId: number) =>
  SWAP_LIST.find(
    listing => listing.chainId === chainId && listing.name === (LIST_NAME[symbol] ?? symbol),
  )?.address ?? fresh();

/** A coin at its swap-list address when it has one, a made-up one when not. */
const asset = (
  symbol: string,
  chainId: number,
  balance = 0,
  overrides: Partial<SwapAssetWithBalance> = {},
): SwapAssetWithBalance => {
  const address = overrides.address ?? listedAt(symbol, chainId);
  return {
    chainId,
    address,
    symbol,
    name: symbol,
    decimals: 6,
    isNative: address === zeroAddress,
    balance,
    balanceRaw: BigInt(Math.round(balance * 1e6)),
    balanceUsd: balance,
    priceUsd: 1,
    swappable: true,
    ...overrides,
  };
};

const keys = (rows: SwapAssetRow[]) => rows.map(row => row.key);

const key = (a: SwapAssetWithBalance) => `${a.chainId}:${a.address.toLowerCase()}`;

describe('the route matrix', () => {
  it('swaps Fuse with Fuse, and Ethereum, Base and BNB Chain among themselves', () => {
    expect(isSwapPairOpen(FUSE, FUSE)).toBe(true);
    expect(isSwapPairOpen(BASE, BASE)).toBe(true);
    expect(isSwapPairOpen(BASE, ETHEREUM)).toBe(true);
    expect(isSwapPairOpen(BSC, BASE)).toBe(true);
  });

  it('swaps Fuse with Ethereum, Base and BNB Chain both ways', () => {
    for (const other of [ETHEREUM, BASE, BSC]) {
      expect(isSwapPairOpen(FUSE, other)).toBe(true);
      expect(isSwapPairOpen(other, FUSE)).toBe(true);
    }
  });

  it('leaves Arbitrum and Polygon out, Fuse included', () => {
    expect(isSwapPairOpen(FUSE, ARBITRUM)).toBe(false);
    expect(isSwapPairOpen(ARBITRUM, FUSE)).toBe(false);
    expect(isSwapPairOpen(POLYGON, FUSE)).toBe(false);
    expect(isSwapPairOpen(ARBITRUM, BASE)).toBe(false);
    expect(isSwapPairOpen(ARBITRUM, ARBITRUM)).toBe(false);
  });
});

describe('You pay', () => {
  const usdcFuse = asset('USDCe', FUSE, 30);
  const usdcBase = asset('USDC', BASE, 12.1);
  const usdt = asset('USDT', FUSE, 5);
  const eurc = asset('EURC', BASE, 8);
  const usdYield = asset('soUSD', FUSE, 18.43, { balanceUsd: 19.94 });
  const fuseNative = asset('FUSE', FUSE, 145, { balanceUsd: 1.2 });
  const wfuse = asset('WFUSE', FUSE, 10, { balanceUsd: 0.1 });
  const ethBase = asset('ETH', BASE, 0.0081, { balanceUsd: 31.46 });
  // Held, but not swappable: on the swap list, not in this environment's catalogue.
  const usdYieldBase = asset('soUSD', BASE, 5, { swappable: false, balanceUsd: 5.41 });
  const usdcArbitrum = asset('USDC', ARBITRUM, 3);
  const ethYield = asset('soETH', FUSE, 2);
  const oldUsdc = asset('USDC', FUSE, 1, {
    address: fresh(),
    name: 'Fuse Bridged USDC (Deprecated)',
  });
  // FUSE on Base is on the list, under the FUSE row; FUSE bridged elsewhere is not.
  const baseFuse = asset('FUSE', BASE, 50, { balanceUsd: 0.4 });
  const bridgedFuse = asset('FUSE', ETHEREUM, 50, { balanceUsd: 0.4 });
  const notHeld = asset('EURC', ETHEREUM, 0);

  const rows = payAssetRows([
    usdcFuse,
    usdcBase,
    usdt,
    eurc,
    usdYield,
    fuseNative,
    wfuse,
    ethBase,
    usdYieldBase,
    usdcArbitrum,
    ethYield,
    oldUsdc,
    baseFuse,
    bridgedFuse,
    notHeld,
  ]);

  it('orders the joined list by total held value across categories', () => {
    expect(keys(rows)).toEqual(['USDC', 'ETH', 'USD Yield', 'EURC', 'USDT', 'FUSE', 'WFUSE']);
  });

  it('groups USDC under its display name with its canonical ticker', () => {
    const usdc = rows[0];
    expect(usdc).toMatchObject({
      name: 'USD Coin',
      symbol: 'USDC',
      category: 'stablecoins',
      asset: usdcFuse,
      members: [usdcFuse, usdcBase],
    });
    expect(usdc.balanceUsd).toBeCloseTo(42.1);
  });

  it('joins FUSE on Base to native FUSE in one FUSE row, the more valuable first', () => {
    const fuseRow = rows.find(row => row.key === 'FUSE');
    expect(fuseRow).toMatchObject({
      name: 'Fuse',
      symbol: 'FUSE',
      category: 'crypto',
      asset: fuseNative,
      members: [fuseNative, baseFuse],
    });
    expect(fuseRow?.balanceUsd).toBeCloseTo(1.6);
  });

  it('leaves out holdings the swap can’t take: Earn shares withdrawn in Earn, other networks, old coins', () => {
    const shown = rows.flatMap(row => row.members);
    for (const unswappable of [usdYieldBase, usdcArbitrum, ethYield, oldUsdc, bridgedFuse]) {
      expect(shown).not.toContain(unswappable);
    }
  });

  it('leaves out what isn’t held, the rest of the list and Earn included', () => {
    const rows = payAssetRows([
      asset('USDT', FUSE, 0),
      usdcFuse,
      asset('soFUSE', FUSE, 0),
      asset('soEURC', BASE, 0, { swappable: false }),
      usdYield,
      notHeld,
    ]);
    expect(keys(rows)).toEqual(['USDC', 'USD Yield']);
  });

  it('joins USD Yield on Base to the Fuse row, and lists EUR Yield under Earn', () => {
    const soUsdBase = asset('soUSD', BASE, 5, { balanceUsd: 5.47 });
    const soEur = asset('soEUR', BASE, 10, { balanceUsd: 0 });
    const rows = payAssetRows([usdYield, soUsdBase, soEur]);

    expect(keys(rows)).toEqual(['USD Yield', 'EUR Yield']);
    expect(rows[0].members).toEqual([usdYield, soUsdBase]);
    expect(rows[1]).toMatchObject({ name: 'EUR Yield', category: 'earn', asset: soEur });
  });

  it('shows nothing when nothing held can be swapped', () => {
    expect(payAssetRows([usdcArbitrum, ethYield, notHeld])).toEqual([]);
  });

  it('searches by display name, ticker, and the underlying token metadata', () => {
    expect(keys(rows.filter(row => matchesSwapAsset(row, 'USD Coin')))).toEqual(['USDC']);
    expect(keys(rows.filter(row => matchesSwapAsset(row, 'usdce')))).toEqual(['USDC']);
    expect(keys(rows.filter(row => matchesSwapAsset(row, 'sousd')))).toEqual(['USD Yield']);
  });
});

describe('You get', () => {
  // One of everything on the list, plus coins it leaves out.
  const listed = SWAP_LIST.map(listing =>
    asset(listing.name, listing.chainId, 0, {
      address: listing.address,
      symbol: listing.name === 'USDC' && listing.chainId === FUSE ? 'USDCe' : listing.name,
    }),
  );
  const find = (name: string, chainId: number) =>
    listed.find(a => a.chainId === chainId && listedAt(name, chainId) === a.address)!;
  const unlisted = [
    asset('soETH', FUSE),
    asset('FUSE', ETHEREUM),
    asset('soUSD', ETHEREUM),
    asset('ETH', ARBITRUM, 0, { address: zeroAddress }),
    asset('USDC', ARBITRUM),
    asset('VOLT', FUSE),
  ];
  const all = [...listed, ...unlisted];
  const offered = getAssetRows;

  it('prefers Mainnet ETH for Mainnet USDC and respects network-specific routes', () => {
    const from = find('USDC', ETHEREUM);
    const eth = find('ETH', ETHEREUM);
    const baseEth = find('ETH', BASE);
    const row = (reachable: Set<string> | null) =>
      offered(all, { from, reachable }).find(item => item.key === 'ETH');
    expect(row(null)?.members).toEqual([eth, baseEth, find('ETH', BSC)]);
    expect(row(new Set([key(baseEth)]))?.members).toEqual([baseEth]);
  });

  it.each([
    [ETHEREUM, ['WETH', 'WBTC', 'cbBTC', 'AAVE', 'UNI', 'ARB', 'ENA', 'NEAR', 'PAXG', 'WLD']],
    [BSC, ['BNB', 'ETH', 'WBTC', 'AAVE', 'UNI', 'NEAR', 'SOL', 'ZEC']],
    [BASE, ['EURe']],
  ] as const)(
    'offers the verified USDC pairs on chain %i in both directions',
    (chainId, symbols) => {
      const usdc = find('USDC', chainId);
      for (const symbol of symbols) {
        const token = find(symbol, chainId);
        expect(token).toBeDefined();
        const held = { ...token, balanceRaw: 1n };
        expect(payAssetRows([held])[0]?.asset).toBe(held);
        for (const [from, to] of [
          [usdc, token],
          [token, usdc],
        ]) {
          const rows = offered(all, { from, reachable: new Set([key(to)]) });
          expect(rows.find(row => row.key === to.symbol)?.asset).toBe(to);
        }
      }
    },
  );

  it('lists only what the paying coin can become, nothing off the swap list', () => {
    const from = find('USDC', FUSE);
    const rows = offered(all, { from, reachable: null });
    expect(keys(rows)).toEqual([
      'USDC',
      'USDT',
      'EURC',
      'EURe',
      'USD Yield',
      'EUR Yield',
      'FUSE Yield',
      'FUSE',
      'WFUSE',
      ...NETWORK_CRYPTO,
      ...STOCKS,
    ]);
    expect(rows.find(row => row.key === 'EURC')).toMatchObject({
      name: 'Euro Coin',
      symbol: 'EURC',
    });
    expect(rows.find(row => row.key === 'ETH')).toMatchObject({ name: 'Ethereum', symbol: 'ETH' });
  });

  it('lists each stock token by its company, under Stocks', () => {
    const rows = offered(all, { from: find('USDC', BASE), reachable: null });
    expect(rows.find(row => row.key === 'AAPLc')).toMatchObject({
      name: 'Apple',
      symbol: 'AAPLc',
      category: 'stocks',
      asset: find('AAPLc', BASE),
    });
  });

  it('leaves out the coin being paid with when it is on no other network', () => {
    const from = find('WFUSE', FUSE);
    const names = keys(offered(all, { from, reachable: null }));
    expect(names).not.toContain('WFUSE');
    expect(names).toContain('FUSE');
  });

  // LI.FI delivers WFUSE into Fuse, never native FUSE, so native FUSE is offered only for a Fuse
  // coin (Algebra, or the wrap screen for WFUSE).
  it('offers FUSE on Base for native FUSE, and WFUSE (not native FUSE) for FUSE on Base', () => {
    const fromFuse = offered(all, { from: find('FUSE', FUSE), reachable: null });
    expect(fromFuse.find(row => row.key === 'FUSE')?.members).toEqual([find('FUSE', BASE)]);
    const fromBase = offered(all, { from: find('FUSE', BASE), reachable: null });
    expect(fromBase.find(row => row.key === 'FUSE')).toBeUndefined();
    expect(fromBase.find(row => row.key === 'WFUSE')?.members).toEqual([find('WFUSE', FUSE)]);
  });

  it('delivers FUSE on Base for a Base coin, without native FUSE on Fuse', () => {
    const rows = offered(all, { from: find('USDC', BASE), reachable: null });
    expect(rows.find(row => row.key === 'FUSE')).toMatchObject({
      asset: find('FUSE', BASE),
      members: [find('FUSE', BASE)],
    });
  });

  it('still offers native FUSE for a Fuse coin', () => {
    const rows = offered(all, { from: find('WFUSE', FUSE), reachable: null });
    expect(rows.find(row => row.key === 'FUSE')?.members).toContainEqual(find('FUSE', FUSE));
  });

  it('offers Base, Ethereum and BNB Chain coins for a Fuse coin, the Fuse one first', () => {
    const from = find('soUSD', FUSE);
    const rows = offered(all, { from, reachable: null });
    expect(keys(rows)).toEqual([
      'USDC',
      'USDT',
      'EURC',
      'EURe',
      // USD Yield on Base: another coin than the Fuse share being paid with.
      'USD Yield',
      'EUR Yield',
      'FUSE Yield',
      'FUSE',
      'WFUSE',
      ...NETWORK_CRYPTO,
      ...STOCKS,
    ]);
    const [usdc, , eurc] = rows;
    expect(usdc.members).toEqual([
      find('USDC', FUSE),
      find('USDC', BASE),
      find('USDC', ETHEREUM),
      find('USDC', BSC),
    ]);
    expect(eurc).toMatchObject({
      asset: find('EURC', BASE),
      name: 'Euro Coin',
    });
  });

  it('offers WFUSE, FUSE on Base and the other networks’ coins for FUSE', () => {
    const from = find('FUSE', FUSE);
    const crypto = offered(all, { from, reachable: null }).filter(row => row.category === 'crypto');
    expect(keys(crypto)).toEqual(['FUSE', 'WFUSE', ...NETWORK_CRYPTO]);
  });

  // The flow hands FUSE to WFUSE to the old wrap form when "You get" is the
  // router's wrapped FUSE, so the listed WFUSE has to be that token.
  it('lists the WFUSE the wrap form takes', () => {
    const wfuse = SWAP_LIST.find(listing => listing.name === 'WFUSE');
    expect(wfuse?.address.toLowerCase()).toBe(WNATIVE[FUSE].address.toLowerCase());
  });

  it('offers Fuse coins for a Base coin, Earn included, and the other networks', () => {
    const from = find('USDC', BASE);
    const rows = offered(all, { from, reachable: null });
    expect(keys(rows)).toEqual([
      'USDC',
      'USDT',
      'EURC',
      'EURe',
      'USD Yield',
      'EUR Yield',
      'FUSE Yield',
      'FUSE',
      'WFUSE',
      ...NETWORK_CRYPTO,
      ...STOCKS,
    ]);
    const [usdc, usdt, eurc] = rows;
    expect(usdc.members).toEqual([find('USDC', FUSE), find('USDC', ETHEREUM), find('USDC', BSC)]);
    expect(usdt.asset).toBe(find('USDT', BASE));
    expect(usdt.members).toContain(find('USDT', FUSE));
    expect(eurc.asset).toBe(find('EURC', BASE));
  });

  it('delivers USD and EUR Yield on Base for a Base coin when the backend routes there', () => {
    const from = find('EURC', BASE);
    const reachable = new Set([key(find('soUSD', BASE)), key(find('soEUR', BASE))]);
    const rows = offered(all, { from, reachable });
    const row = (key: string) => rows.find(candidate => candidate.key === key)!;

    // Base first, as the paying network; Fuse's share still arrives over the paymaster.
    expect(row('USD Yield').members).toEqual([find('soUSD', BASE), find('soUSD', FUSE)]);
    expect(row('EUR Yield')).toMatchObject({ category: 'earn', asset: find('soEUR', BASE) });
  });

  it('leaves out USD and EUR Yield on Base when the backend has no route there', () => {
    const rows = offered(all, { from: find('EURC', BASE), reachable: new Set<string>() });

    expect(keys(rows)).not.toContain('EUR Yield');
    expect(rows.find(row => row.key === 'USD Yield')?.members).toEqual([find('soUSD', FUSE)]);
  });

  it('delivers on the paying network when it can, then Fuse, then Base before Ethereum', () => {
    const from = find('USDT', BSC);
    const rows = offered(all, { from, reachable: null });
    const stablecoins = rows.filter(row => row.category === 'stablecoins');
    expect(stablecoins.map(row => row.asset)).toEqual([
      find('USDC', BSC),
      find('USDT', FUSE),
      find('EURC', BASE),
      find('EURe', BASE),
    ]);
    expect(rows.find(row => row.key === 'ETH')?.asset).toBe(find('ETH', BSC));
  });

  it('keeps to the backend’s routes off Fuse once it has them, and offers Fuse whatever they say', () => {
    const from = find('ETH', BASE);
    const reachable = new Set([key(find('USDT', BASE)), key(find('EURC', ETHEREUM))]);
    const rows = offered(all, { from, reachable });
    expect(keys(rows)).toEqual([
      'USDC',
      'USDT',
      'EURC',
      'USD Yield',
      'FUSE Yield',
      'FUSE',
      'WFUSE',
    ]);
    const row = (key: string) => rows.find(candidate => candidate.key === key)!;
    // LI.FI's map has no route to USDC off Fuse, so it arrives on Fuse.
    expect(row('USDC').members).toEqual([find('USDC', FUSE)]);
    expect(row('USDT').asset).toBe(find('USDT', BASE));
    expect(row('EURC').asset).toBe(find('EURC', ETHEREUM));
    expect(row('WETH')).toBeUndefined();
  });

  it('keeps to the backend’s list off Fuse for a Fuse coin, and offers every Fuse coin', () => {
    const from = find('USDC', FUSE);
    // What a sponsored swap delivers off Fuse: USDC, ETH on Base, USDT off Base.
    const reachable = new Set(
      [
        find('USDC', BASE),
        find('USDC', ETHEREUM),
        find('USDC', BSC),
        find('USDT', ETHEREUM),
        find('USDT', BSC),
        find('ETH', BASE),
      ].map(key),
    );
    const rows = offered(all, { from, reachable });
    expect(keys(rows)).toEqual(['USDC', 'USDT', 'USD Yield', 'FUSE Yield', 'FUSE', 'WFUSE', 'ETH']);
    const [usdc, usdt] = rows;
    expect(usdc.members).toEqual([find('USDC', BASE), find('USDC', ETHEREUM), find('USDC', BSC)]);
    expect(usdt.asset).toBe(find('USDT', FUSE));
    expect(usdt.members).not.toContain(find('USDT', BASE));
  });

  it('offers only Fuse coins for a Fuse coin that can’t leave Fuse', () => {
    const from = find('FUSE Yield', FUSE);
    const rows = offered(all, { from, reachable: new Set<string>() });
    expect(keys(rows)).toEqual(['USDC', 'USDT', 'USD Yield', 'FUSE', 'WFUSE']);
    for (const row of rows) {
      expect(row.members.every(member => member.chainId === FUSE)).toBe(true);
    }
  });
});

describe('names and fee copy', () => {
  it('calls a share token by its product', () => {
    expect(assetDisplayName({ symbol: 'soUSD' })).toBe('USD Yield');
    expect(assetDisplayName({ symbol: 'USDCe' })).toBe('USDC');
  });

  it('names the canonical Fuse USD Yield contract by its listing for any ticker', () => {
    expect(
      assetDisplayName({
        symbol: 'fUSDC',
        chainId: FUSE,
        address: PRODUCTION_VAULT_ADDRESSES.fuse.vault,
      }),
    ).toBe('USD Yield');
  });

  it('explains the plan fee', () => {
    expect(swapFeeFootnote('core')).toBe('Core plan fee. Prime pays 0.25%, Ultra pays nothing.');
    expect(swapFeeFootnote('ultra')).toBe('Ultra pays no swap fee.');
    expect(swapFeeFootnote(undefined)).toBeUndefined();
  });
});
