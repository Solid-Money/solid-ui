import {
  Address,
  decodeAbiParameters,
  decodeFunctionData,
  parseAbiParameters,
  zeroAddress,
} from 'viem';
import { base, fuse, mainnet } from 'viem/chains';

import ETHEREUM_TELLER_ABI from '@/lib/abis/EthereumTeller';
import { SwapAssetWithBalance } from '@/lib/types/lifi-swap';

jest.mock('@/lib/wagmi', () => ({ publicClient: jest.fn() }));

/** Production's soUSD share and teller on each chain. */
const FUSE_SOUSD: Address = '0x75333830E7014e909535389a6E5b0C02aA62ca27';
const FUSE_TELLER: Address = '0x220d4667AA06E0Aa39f62c601690848f2e48BC15';
const BASE_SOUSD: Address = '0x3c0c8f95D7f4265B2dc5575eBc37a6945c7a7A31';
const BASE_TELLER: Address = '0xf84cAB7b080fDE4C19C303bd7A1A60beEbe11c13';
const BASE_USDC: Address = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const SAFE: Address = '0x1111111111111111111111111111111111111111';

type SwapChains = typeof import('@/constants/swapChains');
type SwapAssets = typeof import('@/lib/swapAssets');
type YieldBridge = typeof import('@/lib/yieldBridge');

/**
 * The swap modules as a build with these soUSD deployments loads them. Jest runs
 * as a QA build, whose Fuse share isn't production's and which has no Base one.
 */
const load = (
  baseLeg: { vault: Address; teller: Address } = { vault: BASE_SOUSD, teller: BASE_TELLER },
) => {
  let modules: { chains: SwapChains; assets: SwapAssets; bridge: YieldBridge } | undefined;
  jest.isolateModules(() => {
    jest.doMock('@/lib/config', () => {
      const actual = jest.requireActual('@/lib/config');
      return {
        ...actual,
        ADDRESSES: {
          ...actual.ADDRESSES,
          fuse: { ...actual.ADDRESSES.fuse, vault: FUSE_SOUSD, teller: FUSE_TELLER },
          base: { ...actual.ADDRESSES.base, vault: baseLeg.vault, teller: baseLeg.teller },
        },
      };
    });
    /* eslint-disable @typescript-eslint/no-require-imports */
    modules = {
      chains: require('@/constants/swapChains'),
      assets: require('@/lib/swapAssets'),
      bridge: require('@/lib/yieldBridge'),
    };
    /* eslint-enable @typescript-eslint/no-require-imports */
  });
  jest.dontMock('@/lib/config');
  return modules!;
};

const coin = (chainId: number, address: Address, symbol: string): SwapAssetWithBalance => ({
  chainId,
  address,
  symbol,
  name: symbol,
  decimals: 6,
  isNative: false,
  balance: 0,
  balanceRaw: 0n,
  balanceUsd: 0,
  priceUsd: 1,
  swappable: true,
});

describe('yieldBridgeRoute', () => {
  const { chains } = load();

  it('moves USD Yield from Fuse to Base over the Fuse teller', () => {
    expect(
      chains.yieldBridgeRoute(
        { chainId: fuse.id, address: FUSE_SOUSD.toLowerCase() },
        { chainId: base.id, address: BASE_SOUSD },
      ),
    ).toEqual({
      name: 'USD Yield',
      srcChainId: fuse.id,
      dstChainId: base.id,
      srcShare: FUSE_SOUSD,
      srcTeller: FUSE_TELLER,
    });
  });

  it('moves USD Yield from Base to Fuse over the Base teller', () => {
    expect(
      chains.yieldBridgeRoute(
        { chainId: base.id, address: BASE_SOUSD },
        { chainId: fuse.id, address: FUSE_SOUSD },
      ),
    ).toMatchObject({ srcChainId: base.id, dstChainId: fuse.id, srcTeller: BASE_TELLER });
  });

  it('takes no other pair', () => {
    const fuseShare = { chainId: fuse.id, address: FUSE_SOUSD };
    expect(chains.yieldBridgeRoute(fuseShare, fuseShare)).toBeUndefined();
    expect(
      chains.yieldBridgeRoute(fuseShare, { chainId: base.id, address: BASE_USDC }),
    ).toBeUndefined();
    expect(
      chains.yieldBridgeRoute(
        { chainId: base.id, address: BASE_USDC },
        { chainId: fuse.id, address: FUSE_SOUSD },
      ),
    ).toBeUndefined();
    expect(
      chains.yieldBridgeRoute(fuseShare, { chainId: mainnet.id, address: BASE_SOUSD }),
    ).toBeUndefined();
  });

  it('offers no move in a build without the Base deployment', () => {
    const qa = load({ vault: zeroAddress, teller: zeroAddress });
    expect(
      qa.chains.yieldBridgeRoute(
        { chainId: fuse.id, address: FUSE_SOUSD },
        { chainId: base.id, address: zeroAddress },
      ),
    ).toBeUndefined();
  });
});

describe('the teller call', () => {
  const { chains, bridge } = load();
  const route = chains.yieldBridgeRoute(
    { chainId: fuse.id, address: FUSE_SOUSD },
    { chainId: base.id, address: BASE_SOUSD },
  )!;

  it('sends the shares to the Safe on Base, paying the fee in FUSE as its value', () => {
    const fee = 39_607_657_418_305_496_185n;
    const call = bridge.buildYieldBridgeCall(route, 100_000_000n, SAFE, fee);

    expect(call).toMatchObject({ to: FUSE_TELLER, value: fee });
    const { functionName, args } = decodeFunctionData({
      abi: ETHEREUM_TELLER_ABI,
      data: call.data,
    });
    expect(functionName).toBe('bridge');
    const [shares, to, wildcard, feeToken, maxFee] = args as readonly [
      bigint,
      Address,
      `0x${string}`,
      Address,
      bigint,
    ];
    expect([shares, to, feeToken, maxFee]).toEqual([
      100_000_000n,
      SAFE,
      bridge.NATIVE_FEE_TOKEN,
      fee,
    ]);
    // Base's LayerZero endpoint id.
    expect(decodeAbiParameters(parseAbiParameters('uint32'), wildcard)).toEqual([30184]);
  });

  it('keeps FUSE back for gas on Fuse, nothing on Base', () => {
    const back = chains.yieldBridgeRoute(
      { chainId: base.id, address: BASE_SOUSD },
      { chainId: fuse.id, address: FUSE_SOUSD },
    )!;
    expect(bridge.yieldBridgeReserve(route)).toBeGreaterThan(0n);
    expect(bridge.yieldBridgeReserve(back)).toBe(0n);
  });

  it('needs the fee and the reserve in the native balance', () => {
    expect(bridge.coversYieldBridgeFee(110n, 100n, 10n)).toBe(true);
    expect(bridge.coversYieldBridgeFee(109n, 100n, 10n)).toBe(false);
  });
});

describe('You get, for a yield share', () => {
  const { assets } = load();
  const fuseShare = coin(fuse.id, FUSE_SOUSD, 'soUSD');
  const baseShare = coin(base.id, BASE_SOUSD, 'soUSD');

  it('offers the share on the other chain even where LI.FI routes nothing', () => {
    for (const [from, to] of [
      [fuseShare, baseShare],
      [baseShare, fuseShare],
    ]) {
      const rows = assets.getAssetRows([fuseShare, baseShare], { from, reachable: new Set() });
      expect(rows.find(row => row.key === 'USD Yield')?.members).toEqual([to]);
    }
  });
});
