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
// axios's fetch adapter trips over Expo's stream polyfill under jest; nothing here calls it.
jest.mock('axios', () => ({ __esModule: true, default: { get: jest.fn() } }));

/** Production's soUSD share and teller on each chain. */
const FUSE_SOUSD: Address = '0x75333830E7014e909535389a6E5b0C02aA62ca27';
const FUSE_TELLER: Address = '0x220d4667AA06E0Aa39f62c601690848f2e48BC15';
const BASE_SOUSD: Address = '0x3c0c8f95D7f4265B2dc5575eBc37a6945c7a7A31';
const BASE_TELLER: Address = '0xf84cAB7b080fDE4C19C303bd7A1A60beEbe11c13';
const BASE_USDC: Address = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
/** Production's soFUSE share and teller on each chain. */
const FUSE_SOFUSE: Address = '0xb33c8F0b0816fd147FCF896C594a3ef408845e2C';
const FUSE_SOFUSE_TELLER: Address = '0x4Aa13c96d45FDF14731acEF8F6a2DBf17D6BD53c';
const BASE_SOFUSE: Address = '0x3fcd0406ea6996d7218aA1301313Cc16E4747835';
const BASE_SOFUSE_TELLER: Address = '0x8DF1F39cf82525969689c5da0Ea8E9CB36e93238';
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
          fuse: {
            ...actual.ADDRESSES.fuse,
            vault: FUSE_SOUSD,
            teller: FUSE_TELLER,
            fuseVault: FUSE_SOFUSE,
            fuseTeller: FUSE_SOFUSE_TELLER,
          },
          base: {
            ...actual.ADDRESSES.base,
            vault: baseLeg.vault,
            teller: baseLeg.teller,
            soFuseVault: BASE_SOFUSE,
            soFuseTeller: BASE_SOFUSE_TELLER,
          },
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

  it('moves FUSE Yield between Fuse and Base over each side\u2019s soFUSE teller', () => {
    expect(
      chains.yieldBridgeRoute(
        { chainId: fuse.id, address: FUSE_SOFUSE },
        { chainId: base.id, address: BASE_SOFUSE.toLowerCase() },
      ),
    ).toEqual({
      name: 'FUSE Yield',
      srcChainId: fuse.id,
      dstChainId: base.id,
      srcShare: FUSE_SOFUSE,
      srcTeller: FUSE_SOFUSE_TELLER,
    });
    expect(
      chains.yieldBridgeRoute(
        { chainId: base.id, address: BASE_SOFUSE },
        { chainId: fuse.id, address: FUSE_SOFUSE },
      ),
    ).toMatchObject({ name: 'FUSE Yield', srcTeller: BASE_SOFUSE_TELLER });
  });

  it('never moves one yield share into another', () => {
    expect(
      chains.yieldBridgeRoute(
        { chainId: fuse.id, address: FUSE_SOUSD },
        { chainId: base.id, address: BASE_SOFUSE },
      ),
    ).toBeUndefined();
    expect(
      chains.yieldBridgeRoute(
        { chainId: fuse.id, address: FUSE_SOFUSE },
        { chainId: base.id, address: BASE_SOUSD },
      ),
    ).toBeUndefined();
  });

  it('lists FUSE Yield on Base in the swap list', () => {
    expect(
      chains.SWAP_LIST.some(
        listing =>
          listing.chainId === base.id &&
          listing.address === BASE_SOFUSE &&
          listing.name === 'FUSE Yield' &&
          listing.category === 'earn',
      ),
    ).toBe(true);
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

describe('settling a teller move from LayerZero', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { layerzeroDeliveryStatus } = require('@/lib/utils/layerzero');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { layerzeroSourceHash } = require('@/constants/transaction');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { TransactionType } = require('@/lib/types');
  const message = (name: string) => ({ status: { name, message: '' } });
  const HASH = `0x${'ab'.repeat(32)}`;

  it('calls it delivered only once every message from the transaction is', () => {
    expect(layerzeroDeliveryStatus({ data: [message('DELIVERED')] })).toBe('delivered');
    expect(layerzeroDeliveryStatus({ data: [message('DELIVERED'), message('INFLIGHT')] })).toBe(
      'pending',
    );
    expect(layerzeroDeliveryStatus({ data: [message('DELIVERED'), message('DELIVERED')] })).toBe(
      'delivered',
    );
  });

  it('waits while LayerZero Scan has not indexed it, and reports a failed or blocked message', () => {
    expect(layerzeroDeliveryStatus({ data: [] })).toBe('pending');
    expect(layerzeroDeliveryStatus(undefined)).toBe('pending');
    expect(layerzeroDeliveryStatus({ data: [message('FAILED')] })).toBe('failed');
    expect(layerzeroDeliveryStatus({ data: [message('DELIVERED'), message('BLOCKED')] })).toBe(
      'failed',
    );
  });

  it('follows a teller move by its source hash, or a migration row by metadata.txHash', () => {
    expect(layerzeroSourceHash({ type: TransactionType.BRIDGE, hash: HASH })).toBe(HASH);
    expect(layerzeroSourceHash({ type: TransactionType.BRIDGE, metadata: { txHash: HASH } })).toBe(
      HASH,
    );
    expect(layerzeroSourceHash({ type: TransactionType.BRIDGE })).toBeUndefined();
    expect(layerzeroSourceHash({ type: TransactionType.SEND, hash: HASH })).toBeUndefined();
  });
});
