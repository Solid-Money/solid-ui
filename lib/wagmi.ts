import { Platform } from 'react-native';
import { Chain, createPublicClient } from 'viem';
import { createConfig, http } from 'wagmi';
import { getWalletClient } from 'wagmi/actions';
import { arbitrum, base, baseSepolia, bsc, fuse, mainnet, optimism, polygon } from 'wagmi/chains';

import { ALCHEMY_CHAIN_URLS } from '@/constants/alchemy';
import { alchemyFetch, isAlchemyUrl } from '@/lib/alchemyAuth';

polyfill();

const chains: [Chain, ...Chain[]] = [
  fuse,
  mainnet,
  polygon,
  base,
  baseSepolia,
  arbitrum,
  bsc,
  optimism,
];

export const getChain = (chainId: number): Chain | undefined => {
  return chains.find((chain: Chain) => chain.id === chainId);
};

/**
 * Keyless: Alchemy URLs here carry no API key, and are only useful through
 * `chainTransport`, which authorizes each request (lib/alchemyAuth.ts).
 * Optimism is a deposit chain only (see `WALLET_ONLY_CHAINS`): read for
 * balances, and sent from like any other chain the Safe holds tokens on.
 */
const rpcUrls: Record<number, string> = {
  ...ALCHEMY_CHAIN_URLS,
  [fuse.id]: fuse.rpcUrls.default.http[0],
  [baseSepolia.id]: 'https://base-sepolia.g.alchemy.com/v2',
};

/**
 * The http transport for a chain: Alchemy chains send the Alchemy JWT (or the
 * fallback API key) with every request. Use it for any client built outside
 * this module rather than `http(url)`, which would reach Alchemy unauthorized.
 */
export const chainTransport = (chainId: number): ReturnType<typeof http> => {
  const url = rpcUrls[chainId];
  return url && isAlchemyUrl(url) ? http(url, { fetchFn: alchemyFetch }) : http(url);
};

const transports: Record<number, ReturnType<typeof http>> = Object.fromEntries(
  chains.map(chain => [chain.id, chainTransport(chain.id)]),
);

const createChainClient = (chainId: number) =>
  createPublicClient({
    chain: chains.find(chain => chain.id === chainId),
    transport: chainTransport(chainId),
    // Contract reads made in the same tick go out as one Multicall3 eth_call,
    // billed by Alchemy as a single 26 CU call however many reads it carries.
    // viem only batches plain reads (no account, value or gas) and falls back
    // to a normal eth_call on a chain without Multicall3.
    batch: { multicall: true },
  });

const publicClients = new Map<number, ReturnType<typeof createChainClient>>();

/**
 * One client per chain. viem batches per client, so the fresh client every
 * call used to build could never share a request with anything.
 */
export const publicClient = (chainId: number) => {
  let client = publicClients.get(chainId);
  if (!client) {
    client = createChainClient(chainId);
    publicClients.set(chainId, client);
  }
  return client;
};

export const getWallet = (chainId: number) => {
  return getWalletClient(config, { chainId });
};

export const config = createConfig({
  chains,
  transports,
  // batch: { multicall: true },
});

export const fuseConfig = createConfig({
  chains: [fuse],
  transports: {
    [fuse.id]: chainTransport(fuse.id),
  },
});

// see: https://github.com/MobileWalletProtocol/smart-wallet-expo-example/blob/ab34404a875fffafb7b1b3e179dd61b22a20490c/src/wagmiDemo.tsx#L122
function polyfill() {
  if (Platform.OS === 'web') return;

  const noop = (() => {}) as any;

  window.addEventListener = noop;
  window.dispatchEvent = noop;
  window.removeEventListener = noop;
  window.CustomEvent = function CustomEvent() {
    return {};
  } as any;
}
