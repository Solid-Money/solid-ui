import { fuse } from 'viem/chains';

import { USDC_STARGATE } from '@/constants/addresses';
import { CHAIN_NAMES } from '@/constants/chains';

import type { TokenBalance } from '@/lib/types';

type SendToken = Pick<TokenBalance, 'chainId' | 'contractAddress' | 'contractTickerSymbol'> &
  Partial<Pick<TokenBalance, 'contractName'>>;

/**
 * Tokens the wallet lists under another coin's symbol, by chain and lower-case
 * address, with the symbol the chain itself gives them.
 *
 * Balances rename Fuse's Stargate-bridged USDC ("USDC.E" on chain) to plain
 * "USDC" so it counts with the user's other dollars. In Send that hid which
 * coin was leaving: a customer picked "USDC" meaning Arbitrum and sent Fuse
 * USDC.e to a card address that cannot receive it. Send shows the real one.
 */
const ON_CHAIN_SYMBOLS: Record<number, Record<string, string>> = {
  [fuse.id]: { [USDC_STARGATE.toLowerCase()]: 'USDC.e' },
};

/** The symbol to show for a token being sent: the chain's own where balances renamed it. */
export function sendTokenSymbol(token: SendToken): string {
  return (
    ON_CHAIN_SYMBOLS[token.chainId]?.[token.contractAddress?.toLowerCase() ?? ''] ??
    token.contractTickerSymbol
  );
}

/** The network a token is sent on, by name. */
export function sendNetworkName(chainId: number): string {
  return CHAIN_NAMES[chainId] ?? `Chain ${chainId}`;
}

/**
 * The line under a token in the Send picker: its full name, then the network
 * it leaves on — "Stargate Bridged USDC · Fuse network".
 */
export function sendTokenSubtitle(token: SendToken): string {
  const symbol = sendTokenSymbol(token);
  const name = token.contractName?.trim();
  const label = name && name.toLowerCase() !== symbol.toLowerCase() ? name : symbol;
  return `${label} · ${sendNetworkName(token.chainId)} network`;
}

/**
 * The reminder on the review screen. A send cannot be recalled, and an
 * exchange or card address usually accepts a coin on one network only.
 */
export function sendNetworkNotice(token: SendToken): string {
  return `This sends ${sendTokenSymbol(token)} on ${sendNetworkName(token.chainId)}. Only send to an address that accepts it on ${sendNetworkName(token.chainId)} — a deposit address on another network may not receive it.`;
}
