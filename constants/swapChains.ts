import { Address, zeroAddress } from 'viem';
import { arbitrum, base, bsc, fuse, mainnet, polygon } from 'viem/chains';

import { USDC_STARGATE, USDT_STARGATE, WRAPPED_FUSE } from '@/constants/addresses';
import { STOCK_VAULTS } from '@/constants/stockVaults';
import { ADDRESSES, PRODUCTION_VAULT_ADDRESSES } from '@/lib/config';
import { SwapAsset } from '@/lib/types/lifi-swap';

/**
 * Chains the swap form offers, in picker order: the ones the wallet reads
 * balances on and the backend quotes on. Fuse first, as the app's home chain.
 */
export const SWAP_CHAIN_IDS: readonly number[] = [
  fuse.id,
  base.id,
  mainnet.id,
  arbitrum.id,
  polygon.id,
  bsc.id,
];

/**
 * Native currency on each swap chain, at the zero address the wallet, Algebra
 * and LI.FI all use for it. Not in the swaptokens catalogue: the backend
 * accepts native on any swap chain without a listing.
 */
export const NATIVE_SWAP_ASSETS: Record<number, SwapAsset> = {
  [fuse.id]: native(fuse.id, 'FUSE', 'Fuse'),
  [base.id]: native(base.id, 'ETH', 'Ether'),
  [mainnet.id]: native(mainnet.id, 'ETH', 'Ether'),
  [arbitrum.id]: native(arbitrum.id, 'ETH', 'Ether'),
  [polygon.id]: native(polygon.id, 'POL', 'POL'),
  [bsc.id]: native(bsc.id, 'BNB', 'BNB'),
};

function native(chainId: number, symbol: string, name: string): SwapAsset {
  return {
    chainId,
    address: zeroAddress as Address,
    symbol,
    name,
    decimals: 18,
    isNative: true,
  };
}

/** Networks that swap with each other: Fuse, Ethereum, Base and BNB Chain. */
const OPEN_SWAP_NETWORKS: ReadonlySet<number> = new Set([fuse.id, mainnet.id, base.id, bsc.id]);

/**
 * Whether a coin on `fromChainId` swaps for one on `toChainId`. Fuse to Fuse
 * is Algebra. Ethereum, Base and BNB Chain swap among themselves through
 * LI.FI, with every bridge fee taken from the coin sent: the backend denies the
 * bridges that charge one on top. Fuse to or from any of the three goes
 * through LI.FI too, over Stargate, which charges its fee in the sending
 * network's native coin; the sending network's BridgePaymaster makes that call
 * and pays the fee (`LifiSwapQuote.sponsorship`). USDC or USDT moving as
 * itself takes Solid's bridge instead (`solidBridgeRoute`). Arbitrum and
 * Polygon stay out.
 */
export const isSwapPairOpen = (fromChainId: number, toChainId: number) =>
  OPEN_SWAP_NETWORKS.has(fromChainId) && OPEN_SWAP_NETWORKS.has(toChainId);

/** Fuse to Fuse stays on Algebra; anything touching another chain goes through LI.FI. */
export const isLifiRoute = (inputChainId: number, outputChainId: number) =>
  inputChainId !== fuse.id || outputChainId !== fuse.id;

export const swapAssetKey = (asset: { chainId: number; address: string }) =>
  `${asset.chainId}:${asset.address.toLowerCase()}`;

/** The pickers' sections. Euro coins are stablecoins too. */
export type SwapAssetCategory = 'stablecoins' | 'earn' | 'crypto' | 'stocks';

export interface SwapListing {
  chainId: number;
  address: Address;
  /** The row it joins: "USDC" on every network, "USD Yield" for soUSD. */
  name: string;
  category: SwapAssetCategory;
}

const listed = (
  chainId: number,
  address: Address,
  name: string,
  category: SwapAssetCategory,
): SwapListing => ({ chainId, address, name, category });

/**
 * The swap list: exactly what the new pickers offer, in the order "You get"
 * lists them. By contract rather than symbol, since the catalogue also carries
 * look-alikes that aren't swapped here: Fuse's deprecated bridged USDC and USDT,
 * FUSE bridged to networks other than Base, soUSD and soETH outside Fuse. The catalogue
 * still supplies names, decimals and logos, and has to list each ERC-20 for the
 * backend to quote it.
 */
export const SWAP_LIST: readonly SwapListing[] = [
  // Dollars on all four networks, EURC on Base and Ethereum, and Monerium EURe on Base.
  listed(fuse.id, USDC_STARGATE, 'USDC', 'stablecoins'),
  listed(base.id, '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 'USDC', 'stablecoins'),
  listed(mainnet.id, ADDRESSES.ethereum.usdc, 'USDC', 'stablecoins'),
  listed(bsc.id, '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', 'USDC', 'stablecoins'),
  listed(fuse.id, USDT_STARGATE, 'USDT', 'stablecoins'),
  listed(base.id, '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2', 'USDT', 'stablecoins'),
  listed(mainnet.id, ADDRESSES.ethereum.usdt, 'USDT', 'stablecoins'),
  listed(bsc.id, '0x55d398326f99059fF775485246999027B3197955', 'USDT', 'stablecoins'),
  listed(base.id, '0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42', 'EURC', 'stablecoins'),
  listed(mainnet.id, '0x1aBaEA1f7C830bD89Acc67eC4af516284b1bC33c', 'EURC', 'stablecoins'),
  listed(base.id, '0xbf6e2966a9c3d99c9e4d069e04f7bdb9c8aa762c', 'EURe', 'stablecoins'),
  // FUSE and WFUSE at home: FUSE to WFUSE and back is the old wrap screen; any other Fuse coin
  // reaches WFUSE on Algebra. FUSE on Base too (the ERC-20 Fuse's LayerZero token bridge mints,
  // which Base soFUSE takes and FUSE cashback pays there): one "FUSE" row with native FUSE,
  // swapped through LI.FI (Aerodrome's FUSE/WETH pool on Base). Into Fuse it reaches WFUSE or
  // USDC; native FUSE on Fuse has no LI.FI route from any network.
  listed(fuse.id, zeroAddress, 'FUSE', 'crypto'),
  listed(base.id, '0x01facC69EC7360640AA5898E852326752801674A', 'FUSE', 'crypto'),
  listed(fuse.id, WRAPPED_FUSE, 'WFUSE', 'crypto'),
  // ETH groups native Ether on Base and Ethereum with Binance-Peg ETH on BNB Chain.
  listed(base.id, zeroAddress, 'ETH', 'crypto'),
  listed(mainnet.id, zeroAddress, 'ETH', 'crypto'),
  listed(bsc.id, '0x2170ed0880ac9a755fd29b2688956bd959f933f8', 'ETH', 'crypto'),
  listed(base.id, '0x4200000000000000000000000000000000000006', 'WETH', 'crypto'),
  listed(mainnet.id, '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', 'WETH', 'crypto'),
  listed(base.id, '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf', 'cbBTC', 'crypto'),
  listed(mainnet.id, '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf', 'cbBTC', 'crypto'),
  listed(base.id, '0x0555E30da8f98308EdB960aa94C0Db47230d2B9c', 'WBTC', 'crypto'),
  listed(bsc.id, '0x0555e30da8f98308edb960aa94c0db47230d2b9c', 'WBTC', 'crypto'),
  listed(mainnet.id, '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599', 'WBTC', 'crypto'),
  listed(base.id, '0x63706e401c06ac8513145b7687A14804d17f814b', 'AAVE', 'crypto'),
  listed(mainnet.id, '0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9', 'AAVE', 'crypto'),
  listed(bsc.id, '0xfb6115445bff7b52feb98650c87f44907e58f802', 'AAVE', 'crypto'),
  listed(base.id, '0x58538e6A46E07434d7E7375Bc268D3cb839C0133', 'ENA', 'crypto'),
  listed(mainnet.id, '0x57e114b691db790c35207b2e685d4a43181e6061', 'ENA', 'crypto'),
  listed(base.id, '0x311935Cd80B76769bF2ecC9D8Ab7635b2139cf82', 'SOL', 'crypto'),
  listed(bsc.id, '0x570a5d26f7765ecb712c0924e4de545b89fd43df', 'SOL', 'crypto'),
  listed(base.id, '0xc3De830EA07524a0761646a6a4e4be0e114a3C83', 'UNI', 'crypto'),
  listed(bsc.id, '0xbf5140a22578168fd562dccf235e5d43a02ce9b1', 'UNI', 'crypto'),
  listed(mainnet.id, '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984', 'UNI', 'crypto'),
  listed(bsc.id, zeroAddress, 'BNB', 'crypto'),
  listed(mainnet.id, '0xb50721bcf8d664c30412cfbc6cf7a15145234ad1', 'ARB', 'crypto'),
  listed(bsc.id, '0x1fa4a73a3f0133f0025378af00236f3abdee5d63', 'NEAR', 'crypto'),
  listed(mainnet.id, '0x85f17cf997934a597031b2e18a9ab6ebd4b9f6a4', 'NEAR', 'crypto'),
  listed(mainnet.id, '0x45804880de22913dafe09f4980848ece6ecbaf78', 'PAXG', 'crypto'),
  listed(mainnet.id, '0x163f8c2467924be0ae7b5347228cabf260318753', 'WLD', 'crypto'),
  listed(bsc.id, '0x1ba42e5193dfa8b03d15dd1b86a3113bbbef8eeb', 'ZEC', 'crypto'),
  // The swap catalogue and Home preset use the deployed Fuse USD share in every build.
  listed(fuse.id, PRODUCTION_VAULT_ADDRESSES.fuse.vault, 'USD Yield', 'earn'),
  // USD and EUR Yield on Base trade against USDC and EURC in pools LI.FI routes. Base soUSD is
  // production's in every build: QA has none, so it isn't in QA's catalogue and stays off the
  // pickers there. soEUR has a deployment in each, so it follows the build.
  listed(base.id, PRODUCTION_VAULT_ADDRESSES.base.vault, 'USD Yield', 'earn'),
  listed(base.id, ADDRESSES.base.soEurcVault, 'EUR Yield', 'earn'),
  listed(fuse.id, ADDRESSES.fuse.fuseVault, 'FUSE Yield', 'earn'),
  // FUSE Yield on Base (soFUSE, production only): moves one for one with the Fuse share over the
  // tellers (YIELD_BRIDGE_SHARES); against Base FUSE and other Base coins it needs a pool LI.FI
  // routes, and the quote has the last word until there is one.
  ...(ADDRESSES.base.soFuseVault !== zeroAddress
    ? [listed(base.id, ADDRESSES.base.soFuseVault, 'FUSE Yield', 'earn')]
    : []),
  // Coinbase's tokenized stocks on Base (AAPLc…): what the stock vaults take, bought here
  // before a deposit. One row each, named by its symbol.
  ...STOCK_VAULTS.map(stock =>
    listed(base.id, stock.stockToken.address, stock.stockToken.symbol, 'stocks'),
  ),
];

const SWAP_LISTINGS = new Map(SWAP_LIST.map(listing => [swapAssetKey(listing), listing]));

/** The swap list's entry for a coin; undefined when it isn't on the list. */
export const swapListing = (asset: { chainId: number; address: string }) =>
  SWAP_LISTINGS.get(`${asset.chainId}:${asset.address.toLowerCase()}`);

/** A coin Solid's own bridge carries. */
export type SolidBridgeToken = 'USDC' | 'USDT';

type CoinRef = { chainId: number; address: string };

const sameCoin = (a: CoinRef, b: CoinRef) =>
  a.chainId === b.chainId && a.address.toLowerCase() === b.address.toLowerCase();

/**
 * What Solid's bridge moves, by network: Stargate pools whose fee the sending
 * network's BridgePaymaster fronts and takes back in the coin itself
 * (solid-backend cross-chain-send.constants.ts). Base has no USDT pool.
 */
const SOLID_BRIDGE_COINS: readonly (CoinRef & { token: SolidBridgeToken })[] = [
  { chainId: fuse.id, address: USDC_STARGATE, token: 'USDC' },
  { chainId: fuse.id, address: USDT_STARGATE, token: 'USDT' },
  { chainId: base.id, address: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', token: 'USDC' },
  { chainId: mainnet.id, address: ADDRESSES.ethereum.usdc, token: 'USDC' },
  { chainId: mainnet.id, address: ADDRESSES.ethereum.usdt, token: 'USDT' },
  { chainId: bsc.id, address: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d', token: 'USDC' },
  { chainId: bsc.id, address: '0x55d398326f99059fF775485246999027B3197955', token: 'USDT' },
];

export interface SolidBridgeRoute {
  token: SolidBridgeToken;
  srcChainId: number;
  dstChainId: number;
}

/**
 * USDC or USDT moving as itself between Fuse and Ethereum, Base or BNB Chain:
 * a cross-chain send from the user's Safe to itself rather than a LI.FI swap.
 * LI.FI won't build USDC from Ethereum to Fuse below about $60; Stargate has
 * no minimum, and the send takes its fee from the coin. Any other pair across
 * those networks stays on LI.FI.
 */
export function solidBridgeRoute(from: CoinRef, to: CoinRef): SolidBridgeRoute | undefined {
  if ((from.chainId === fuse.id) === (to.chainId === fuse.id)) return undefined;
  if (!isSwapPairOpen(from.chainId, to.chainId)) return undefined;
  const sent = SOLID_BRIDGE_COINS.find(coin => sameCoin(coin, from));
  const landed = SOLID_BRIDGE_COINS.find(coin => sameCoin(coin, to));
  if (!sent || !landed || sent.token !== landed.token) return undefined;
  return { token: sent.token, srcChainId: from.chainId, dstChainId: to.chainId };
}

/** LayerZero endpoint ids of the chains a yield share moves between. */
export const YIELD_BRIDGE_LZ_EID: Readonly<Record<number, number>> = {
  [fuse.id]: 30138,
  [base.id]: 30184,
};

/**
 * Yield shares that move between Fuse and Base over their vault's own LayerZero teller, by row:
 * the share token and teller on each chain. The tellers' `bridge` is public, and the teller
 * burns the shares from the caller itself, so no approval is needed. Addresses follow the build;
 * a chain with no deployment in this build (QA's Base soUSD) offers no move.
 */
const YIELD_BRIDGE_SHARES: readonly {
  name: string;
  legs: Readonly<Record<number, { share: Address; teller: Address }>>;
}[] = [
  {
    name: 'USD Yield',
    legs: {
      [fuse.id]: { share: ADDRESSES.fuse.vault, teller: ADDRESSES.fuse.teller },
      [base.id]: { share: ADDRESSES.base.vault, teller: ADDRESSES.base.teller },
    },
  },
  {
    // soFUSE: both tellers' bridge is public and they are peered (Fuse eid 30138, Base 30184).
    name: 'FUSE Yield',
    legs: {
      [fuse.id]: { share: ADDRESSES.fuse.fuseVault, teller: ADDRESSES.fuse.fuseTeller },
      [base.id]: { share: ADDRESSES.base.soFuseVault, teller: ADDRESSES.base.soFuseTeller },
    },
  },
];

export interface YieldBridgeRoute {
  /** The row both shares are: "USD Yield". */
  name: string;
  srcChainId: number;
  dstChainId: number;
  /** The share sent, on the source chain. */
  srcShare: Address;
  /** The source chain's teller, which burns the shares and sends the message. */
  srcTeller: Address;
}

/**
 * The same yield share moving between Fuse and Base: one for one over the vault's teller, with no
 * swap fee. The Safe pays LayerZero's fee in the source chain's native coin (FUSE or ETH) with
 * the call; nothing sponsors it. Any other pair is undefined.
 */
export function yieldBridgeRoute(from: CoinRef, to: CoinRef): YieldBridgeRoute | undefined {
  if (from.chainId === to.chainId) return undefined;
  for (const { name, legs } of YIELD_BRIDGE_SHARES) {
    const src = legs[from.chainId];
    const dst = legs[to.chainId];
    if (!src || !dst) continue;
    if ([src.share, src.teller, dst.share, dst.teller].includes(zeroAddress)) continue;
    if (!sameCoin({ chainId: from.chainId, address: src.share }, from)) continue;
    if (!sameCoin({ chainId: to.chainId, address: dst.share }, to)) continue;
    return {
      name,
      srcChainId: from.chainId,
      dstChainId: to.chainId,
      srcShare: src.share,
      srcTeller: src.teller,
    };
  }
  return undefined;
}
