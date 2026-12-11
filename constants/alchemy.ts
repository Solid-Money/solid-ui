import { arbitrum, base, bsc, mainnet, optimism, polygon } from 'viem/chains';

/**
 * Alchemy is the primary on-chain data provider for these chains;
 * Blockscout is used as fallback on Alchemy failure. Fuse (122) is not
 * supported by Alchemy and always uses Blockscout. BSC (56) is Alchemy-only
 * (Blockscout has no BSC instance).
 */
export const ALCHEMY_SUPPORTED_CHAIN_IDS: ReadonlySet<number> = new Set([
  mainnet.id,
  base.id,
  polygon.id,
  arbitrum.id,
  bsc.id,
  optimism.id,
]);

/**
 * Keyless: each request is given the signed-in user's Alchemy JWT, or the
 * fallback API key, as it leaves (see `lib/alchemyAuth.ts`).
 */
export const ALCHEMY_CHAIN_URLS: Record<number, string> = {
  [mainnet.id]: 'https://eth-mainnet.g.alchemy.com/v2',
  [base.id]: 'https://base-mainnet.g.alchemy.com/v2',
  [polygon.id]: 'https://polygon-mainnet.g.alchemy.com/v2',
  [arbitrum.id]: 'https://arb-mainnet.g.alchemy.com/v2',
  [bsc.id]: 'https://bnb-mainnet.g.alchemy.com/v2',
  [optimism.id]: 'https://opt-mainnet.g.alchemy.com/v2',
};

export const isAlchemyChain = (chainId: number): boolean =>
  ALCHEMY_SUPPORTED_CHAIN_IDS.has(chainId) && !!ALCHEMY_CHAIN_URLS[chainId];

/**
 * Alchemy network ids, as the Prices API expects them in a
 * `{ network, address }` pair. Same slugs as the RPC subdomains above.
 */
export const ALCHEMY_NETWORKS: Record<number, string> = {
  [mainnet.id]: 'eth-mainnet',
  [base.id]: 'base-mainnet',
  [polygon.id]: 'polygon-mainnet',
  [arbitrum.id]: 'arb-mainnet',
  [bsc.id]: 'bnb-mainnet',
  [optimism.id]: 'opt-mainnet',
};

/**
 * Chains the backend's price route (`POST /accounts/v1/prices`) prices by
 * address, its own `ALCHEMY_PRICE_NETWORKS`. The route leaves out a chain it
 * doesn't know, which the app would take for "no price", so tokens on a chain
 * added to `ALCHEMY_NETWORKS` before the backend has it go to Alchemy directly.
 */
export const BACKEND_PRICE_CHAIN_IDS: ReadonlySet<number> = new Set([
  mainnet.id,
  base.id,
  polygon.id,
  arbitrum.id,
  bsc.id,
]);

/** Keyless, like `ALCHEMY_CHAIN_URLS`: `lib/alchemyAuth.ts` authorizes each request. */
export const ALCHEMY_PRICES_URL = 'https://api.g.alchemy.com/prices/v1/tokens';

/**
 * Symbols per `tokens/by-symbol` request, and addresses per `tokens/by-address`
 * request — Alchemy rejects more than this. A request costs the same 40 CU and
 * one unit of the hourly token_price quota however many it carries.
 */
export const ALCHEMY_PRICE_BATCH_SIZE = 25;

/**
 * Distinct networks per `tokens/by-address` request, per Alchemy's docs. The
 * endpoint accepts more today, but a request past a documented limit is one
 * enforcement change away from failing whole.
 */
export const ALCHEMY_PRICE_MAX_NETWORKS = 3;

export const ALCHEMY_REQUEST_TIMEOUT_MS = 10_000;
