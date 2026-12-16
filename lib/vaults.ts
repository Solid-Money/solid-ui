import { formatUnits, zeroAddress } from 'viem';
import { arbitrum, base, fuse, mainnet } from 'viem/chains';

import {
  BRIDGE_TOKENS,
  type BridgeToken,
  EURC_TOKENS,
  SOBTC_DEPOSIT_TOKENS,
  SOETH_BASE_DEPOSIT_TOKENS,
  SOFUSE_BASE_DEPOSIT_TOKENS,
} from '@/constants/bridge';
import { stockLogo } from '@/constants/stockLogos';
import { getStockVault, getStockVaultByStockSymbol } from '@/constants/stockVaults';
import { VAULTS } from '@/constants/vaults';
import { PRODUCTION_VAULT_ADDRESSES } from '@/lib/config';
import { SOBTC_ADDRESSES } from '@/lib/soBtc';
import { isSoEthBaseConfigured } from '@/lib/soEthWithdraw';
import { isSoFuseBaseConfigured } from '@/lib/soFuseBase';
import { DepositMethod, TokenBalance, Vault, VaultDepositConfig, VaultType } from '@/lib/types';

const DEFAULT_METHODS: DepositMethod[] = [
  'wallet',
  'deposit_directly',
  'credit_card',
  'bank_transfer',
  'buy_crypto',
];

const ALL_SUPPORTED_CHAINS = Object.keys(BRIDGE_TOKENS).map(Number);
const ALL_SUPPORTED_TOKENS = Array.from(
  new Set(Object.values(BRIDGE_TOKENS).flatMap(chain => Object.keys(chain.tokens ?? {}))),
);

/** The vaults a user can deposit into: every listed vault that is not marked coming soon. */
export const LIVE_VAULTS = VAULTS.filter(vault => !vault.isComingSoon);

/** The listed vault of a type. */
export const findVault = (type: VaultType): Vault | undefined =>
  VAULTS.find(vault => vault.type === type);

/** EURC lives outside BRIDGE_TOKENS (see EURC_TOKENS); only a vault that names it may offer it. */
const EURC_SYMBOL = 'EURC';

export type TokenVault = {
  vault: Vault;
  /** Index into VAULTS — what useSavingStore.selectVaultForDeposit expects. */
  index: number;
};

const productionShares = [
  { type: VaultType.USDC, chainId: mainnet.id, address: PRODUCTION_VAULT_ADDRESSES.ethereum.vault },
  { type: VaultType.USDC, chainId: fuse.id, address: PRODUCTION_VAULT_ADDRESSES.fuse.vault },
  { type: VaultType.USDC, chainId: base.id, address: PRODUCTION_VAULT_ADDRESSES.base.vault },
  { type: VaultType.FUSE, chainId: fuse.id, address: PRODUCTION_VAULT_ADDRESSES.fuse.fuseVault },
  {
    type: VaultType.ETH,
    chainId: mainnet.id,
    address: PRODUCTION_VAULT_ADDRESSES.ethereum.soEthVault,
  },
  { type: VaultType.ETH, chainId: fuse.id, address: PRODUCTION_VAULT_ADDRESSES.fuse.soEthVault },
  { type: VaultType.ETH, chainId: base.id, address: PRODUCTION_VAULT_ADDRESSES.base.soEthVault },
  { type: VaultType.FUSE, chainId: base.id, address: PRODUCTION_VAULT_ADDRESSES.base.soFuseVault },
];

/** Display APY only for known share contracts, including production shares in a dev wallet.
 * This does not change the environment-specific savings reads or portfolio accounting. */
export const getEarningTokenVault = (
  token?: Pick<TokenBalance, 'contractAddress' | 'chainId'>,
): TokenVault | undefined => {
  const address = token?.contractAddress?.toLowerCase();
  if (!token || !address) return undefined;
  const matches = (type: VaultType, network: { address: string; chainId: number }) =>
    network.address.toLowerCase() === address &&
    (network.chainId === token.chainId ||
      (type === VaultType.USDC &&
        network.chainId === mainnet.id &&
        (token.chainId === base.id || token.chainId === arbitrum.id)));
  const configured = LIVE_VAULTS.find(vault =>
    vault.vaults.some(network => matches(vault.type, network)),
  );
  const type = configured?.type ?? productionShares.find(share => matches(share.type, share))?.type;
  const vault = LIVE_VAULTS.find(vault => vault.type === type);
  return vault ? { vault, index: VAULTS.indexOf(vault) } : undefined;
};

/** True when the address is a vault share token (soUSD / soFUSE / soETH / soEURC / soAAPL…), i.e. a savings position. */
export const isVaultShareToken = (contractAddress?: string): boolean => {
  const address = contractAddress?.toLowerCase();
  if (!address) return false;

  return LIVE_VAULTS.some(vault => vault.vaults.some(v => v.address.toLowerCase() === address));
};

/**
 * Every Earn share token the app knows, lowercased: each vault's shares on
 * Fuse, Base and Ethereum, the production shares a development wallet may hold,
 * and soBTC on both its chains even in a build that does not list the vault.
 */
const EARN_SHARE_ADDRESSES: ReadonlySet<string> = new Set(
  [
    ...VAULTS.flatMap(vault => vault.vaults.map(entry => entry.address)),
    ...Object.values(PRODUCTION_VAULT_ADDRESSES).flatMap(chain => Object.values(chain)),
    SOBTC_ADDRESSES.base.vault,
    SOBTC_ADDRESSES.ethereum.vault,
  ]
    .map(address => address.toLowerCase())
    .filter(address => address !== zeroAddress),
);

/**
 * Whether a token is an Earn share (soUSD, soEURC, soETH, soBTC, soFUSE) on any
 * chain — the test for "moving this takes money out of Earn".
 *
 * Matched by address against every chain at once, not against the token's own
 * chain or Fuse alone: shares bridge between Fuse, Base and Ethereum and keep
 * counting toward Earn wherever they sit.
 */
export const isEarnShareToken = (address?: string): boolean =>
  !!address && EARN_SHARE_ADDRESSES.has(address.toLowerCase());

/**
 * The vault a wallet token belongs to — matched either as the vault share token
 * (by address) or as the vault's underlying asset (by symbol). Tokens without a
 * vault are not yield bearing, so their coin page hides APY and savings balance.
 */
export const getTokenVault = (token?: {
  contractAddress?: string;
  contractTickerSymbol?: string;
}): TokenVault | undefined => {
  const address = token?.contractAddress?.toLowerCase();
  const symbol = token?.contractTickerSymbol?.toUpperCase();
  if (!address && !symbol) return undefined;

  const vault = LIVE_VAULTS.find(
    v =>
      (!!address && v.vaults.some(entry => entry.address.toLowerCase() === address)) ||
      (!!symbol && (symbol === v.vaultToken.toUpperCase() || symbol === v.name.toUpperCase())),
  );

  return vault ? { vault, index: VAULTS.indexOf(vault) } : undefined;
};

export const getVaultDepositConfig = (vault?: Vault): VaultDepositConfig => {
  const config = vault?.depositConfig;

  return {
    methods: config?.methods?.length ? config.methods : DEFAULT_METHODS,
    supportedChains: config?.supportedChains?.length
      ? config.supportedChains
      : ALL_SUPPORTED_CHAINS,
    supportedTokens: config?.supportedTokens?.length
      ? config.supportedTokens
      : ALL_SUPPORTED_TOKENS,
  };
};

export const getAllowedTokensForChain = (chainId: number, vault?: Vault): string[] => {
  const config = getVaultDepositConfig(vault);
  const tokens = Object.keys(BRIDGE_TOKENS[chainId]?.tokens ?? {});
  // EURC is offered only to a vault that lists it explicitly (soEURC). The default
  // config is built from BRIDGE_TOKENS, so a vault-less call never picks it up.
  if (vault?.depositConfig?.supportedTokens.includes(EURC_SYMBOL) && EURC_TOKENS[chainId]) {
    tokens.push(EURC_SYMBOL);
  }
  // ETH and WETH on Base are offered to soETH alone, from its own table: in
  // BRIDGE_TOKENS they would be offered to bridging and card funding as well.
  if (vault?.type === VaultType.ETH && chainId === base.id && isSoEthBaseConfigured) {
    tokens.push(...Object.keys(SOETH_BASE_DEPOSIT_TOKENS));
  }
  // Likewise FUSE on Base (an ERC-20), offered to soFUSE alone.
  if (vault?.type === VaultType.FUSE && chainId === base.id && isSoFuseBaseConfigured) {
    tokens.push(...Object.keys(SOFUSE_BASE_DEPOSIT_TOKENS));
  }
  // WBTC on Ethereum and on Base is offered to soBTC alone, from its own table.
  if (vault?.type === VaultType.BTC) {
    tokens.push(...Object.keys(SOBTC_DEPOSIT_TOKENS[chainId] ?? {}));
  }
  // Likewise a stock vault's stock token, which only that vault takes, on Base.
  const stock = getStockVault(vault?.type);
  if (stock && chainId === base.id) tokens.push(stock.stockToken.symbol);

  return tokens.filter(symbol => config.supportedTokens.includes(symbol));
};

/** A stock vault's stock token on Base, in the shape the deposit form reads. */
const getStockDepositToken = (chainId: number, symbol: string): BridgeToken | undefined => {
  const stock = chainId === base.id ? getStockVaultByStockSymbol(symbol) : undefined;
  return (
    stock && {
      name: stock.stockToken.symbol,
      fullName: stock.stockToken.name,
      address: stock.stockToken.address,
      decimals: stock.stockToken.decimals,
      icon: stockLogo(stock.ticker) ?? require('@/assets/images/stock-yield.svg'),
      isPermit: false,
    }
  );
};

/**
 * The token a vault deposit sends: BRIDGE_TOKENS for everything but EURC, soETH's
 * Base ETH/WETH, soFUSE's Base FUSE, soBTC's WBTC and the stock tokens, which have their own tables so
 * that listing them for their vault does not offer them anywhere else.
 */
export const getVaultDepositToken = (chainId: number, symbol: string): BridgeToken | undefined =>
  BRIDGE_TOKENS[chainId]?.tokens?.[symbol] ??
  (symbol === EURC_SYMBOL ? EURC_TOKENS[chainId] : undefined) ??
  (chainId === base.id ? SOETH_BASE_DEPOSIT_TOKENS[symbol] : undefined) ??
  (chainId === base.id ? SOFUSE_BASE_DEPOSIT_TOKENS[symbol] : undefined) ??
  SOBTC_DEPOSIT_TOKENS[chainId]?.[symbol] ??
  getStockDepositToken(chainId, symbol);

/** The wallet-token fields `hasDepositableWalletBalance` reads. */
type DepositableToken = Pick<TokenBalance, 'chainId' | 'contractTickerSymbol' | 'balance'>;

/**
 * Whether any of these wallet tokens could be deposited into `vault` — one the
 * vault accepts, held on a chain it accepts, with a non-zero balance.
 *
 * Not the same question as "does the wallet hold anything": the deposit-from-Solid
 * form is per-vault and per-chain (soUSD takes USDC/USDT on any bridged chain,
 * soETH takes ETH/WETH on Ethereum and Base, soFUSE takes FUSE/WFUSE on Fuse and
 * FUSE on Base, soEURC takes EURC on Base), so someone holding only FUSE has funds
 * but none the USD vault could take.
 */
export const hasDepositableWalletBalance = (tokens: DepositableToken[], vault?: Vault): boolean => {
  const { supportedChains, supportedTokens } = getVaultDepositConfig(vault);
  const accepted = new Set(supportedTokens.map(symbol => symbol.toUpperCase()));

  return tokens.some(
    token =>
      supportedChains.includes(token.chainId) &&
      accepted.has(token.contractTickerSymbol?.toUpperCase()) &&
      BigInt(token.balance || '0') > 0n,
  );
};

/** The wallet-token fields `getLargestDepositSelection` reads. */
type RankableToken = DepositableToken & Pick<TokenBalance, 'contractDecimals'>;

/**
 * The chain and token the deposit form should open on: of those `vault` accepts,
 * the one the wallet holds the most of. Undefined when it holds none of them.
 *
 * Ranked by token amount rather than USD value. Each vault takes one asset in its
 * different forms (USDC/USDT, FUSE/WFUSE, ETH/WETH), so amounts already compare
 * like for like, and the pick does not hinge on a price that may be missing.
 * Ties go to the token listed first.
 */
export const getLargestDepositSelection = (
  tokens: RankableToken[],
  vault?: Vault,
): { chainId: number; principalToken: string } | undefined => {
  const { supportedChains } = getVaultDepositConfig(vault);
  let largest: { chainId: number; principalToken: string; amount: number } | undefined;

  for (const token of tokens) {
    if (!supportedChains.includes(token.chainId)) continue;

    // The form selects by deposit-token key (BRIDGE_TOKENS, or EURC for soEURC),
    // so a token without one on this chain is not something it could open on.
    const symbol = token.contractTickerSymbol?.toUpperCase();
    const principalToken = getAllowedTokensForChain(token.chainId, vault).find(
      key => key.toUpperCase() === symbol,
    );
    if (!principalToken) continue;

    const amount = Number(formatUnits(BigInt(token.balance || '0'), token.contractDecimals));
    if (amount > (largest?.amount ?? 0)) {
      largest = { chainId: token.chainId, principalToken, amount };
    }
  }

  return largest && { chainId: largest.chainId, principalToken: largest.principalToken };
};

export const getDefaultDepositSelection = (vault?: Vault) => {
  const config = getVaultDepositConfig(vault);
  const supportedChains = config.supportedChains.length
    ? config.supportedChains
    : ALL_SUPPORTED_CHAINS;
  const chainId =
    supportedChains.find(id => getAllowedTokensForChain(id, vault).length > 0) ??
    supportedChains[0];
  const allowedTokens = chainId ? getAllowedTokensForChain(chainId, vault) : [];
  const principalToken = allowedTokens[0] ?? 'USDC';

  return { chainId, principalToken };
};
