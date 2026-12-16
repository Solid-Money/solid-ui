import {
  type Address,
  type Chain,
  encodeAbiParameters,
  encodeFunctionData,
  erc20Abi,
  formatEther,
  parseAbiParameters,
  zeroAddress,
} from 'viem';
import { readContract } from 'viem/actions';
import { base, fuse } from 'viem/chains';

import Accountant from '@/lib/abis/Accountant';
import BoringQueue_ABI from '@/lib/abis/BoringQueue';
import ETHEREUM_TELLER_ABI from '@/lib/abis/EthereumTeller';
import { ADDRESSES } from '@/lib/config';
import { publicClient } from '@/lib/wagmi';

/**
 * soFUSE on Base.
 *
 * A second soFUSE BoringVault on Base, peered over LayerZero with the Fuse teller, so the one
 * share sits on either chain:
 * - Base deposits take Base FUSE (an ERC-20, never native) from the Solid wallet and mint on Base.
 *   FUSE from anywhere else still mints on Fuse.
 * - Base withdrawals request Base FUSE on the Base queue; Fuse withdrawals stay WFUSE on Fuse.
 * - Shares move between the two chains through the tellers' `bridge`, the user paying the
 *   LayerZero fee in the source chain's native coin (FUSE on Fuse, ETH on Base): no paymaster.
 *
 * Production only: every path is off until the Base addresses are set (`isSoFuseBaseConfigured`).
 */

/** Whether this build has a Base soFUSE deployment. Every Base soFUSE path is off without one. */
export const isSoFuseBaseConfigured =
  ADDRESSES.base.soFuseVault !== zeroAddress &&
  ADDRESSES.base.soFuseTeller !== zeroAddress &&
  ADDRESSES.base.soFuseAccountant !== zeroAddress &&
  ADDRESSES.base.soFuseBoringQueue !== zeroAddress;

export const SOFUSE_DECIMALS = 18;

/**
 * How far below the quoted share count a Base deposit may mint before it reverts. The rate only
 * moves on an accountant update, so this covers one landing between the quote and the user
 * operation, as for soETH and soEURC.
 */
export const SOFUSE_MINT_SLIPPAGE_BPS = 50n;

/** Discount, in basis points, a Base withdraw request offers the solver: 0.01%, as on Fuse. */
export const SOFUSE_WITHDRAW_DISCOUNT_BPS = 1;

/**
 * The `minimumMint` for depositing `amount` Base FUSE at `rateInQuote` (FUSE per share, 18
 * decimals). Mirrors the teller, `shares = amount * ONE_SHARE / rate`, less the slippage allowance.
 */
export const getSoFuseMinimumMint = (amount: bigint, rateInQuote: bigint): bigint => {
  if (amount <= 0n || rateInQuote <= 0n) return 0n;
  const expectedShares = (amount * 10n ** BigInt(SOFUSE_DECIMALS)) / rateInQuote;
  return (expectedShares * (10_000n - SOFUSE_MINT_SLIPPAGE_BPS)) / 10_000n;
};

/** The Base teller's FUSE rate. `Safe` reverts while the accountant is paused. */
export const readSoFuseBaseDepositRate = () =>
  readContract(publicClient(base.id), {
    address: ADDRESSES.base.soFuseAccountant,
    abi: Accountant,
    functionName: 'getRateInQuoteSafe',
    args: [ADDRESSES.base.fuse],
  });

type Call = { to: Address; data: `0x${string}`; value: bigint };

/**
 * The calls a Base soFUSE deposit sends from the Safe, batched in one user operation: approve the
 * VAULT (the BoringVault pulls the FUSE in `enter`) for exactly the amount, then deposit through
 * the teller, which mints to the Safe. Base FUSE is an ERC-20: nothing is sent as value.
 */
export const buildSoFuseBaseDepositCalls = (amount: bigint, minimumMint: bigint): Call[] => [
  {
    to: ADDRESSES.base.fuse,
    data: encodeFunctionData({
      abi: erc20Abi,
      functionName: 'approve',
      args: [ADDRESSES.base.soFuseVault, amount],
    }),
    value: 0n,
  },
  {
    to: ADDRESSES.base.soFuseTeller,
    data: encodeFunctionData({
      abi: ETHEREUM_TELLER_ABI,
      functionName: 'deposit',
      args: [ADDRESSES.base.fuse, amount, minimumMint],
    }),
    value: 0n,
  },
];

/**
 * The calls a Base soFUSE withdrawal sends from the Safe: approve the Base queue for the shares,
 * then request Base FUSE for them. A solver fills the request after the queue's maturity; the
 * FUSE lands in the Safe on Base.
 */
export const buildSoFuseBaseWithdrawCalls = (shares: bigint, secondsToDeadline: number): Call[] => [
  {
    to: ADDRESSES.base.soFuseVault,
    data: encodeFunctionData({
      abi: erc20Abi,
      functionName: 'approve',
      args: [ADDRESSES.base.soFuseBoringQueue, shares],
    }),
    value: 0n,
  },
  {
    to: ADDRESSES.base.soFuseBoringQueue,
    data: encodeFunctionData({
      abi: BoringQueue_ABI,
      functionName: 'requestOnChainWithdraw',
      args: [ADDRESSES.base.fuse, shares, SOFUSE_WITHDRAW_DISCOUNT_BPS, secondsToDeadline],
    }),
    value: 0n,
  },
];

// ---------------------------------------------------------------------------------------------
// Moving shares between Fuse and Base
// ---------------------------------------------------------------------------------------------

/** LayerZero v2 endpoint ids of the two soFUSE tellers. */
export const SOFUSE_LZ_EID = {
  [fuse.id]: 30138,
  [base.id]: 30184,
} as const;

export type SoFuseChainId = keyof typeof SOFUSE_LZ_EID;

/** Paying the LayerZero fee in the source chain's native coin. */
export const NATIVE_FEE_TOKEN: Address = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';

/** One way shares can move: from the chain they sit on to the other one. */
export type SoFuseBridgeRoute = {
  from: SoFuseChainId;
  to: SoFuseChainId;
  fromChain: Chain;
  toChain: Chain;
  /** The source chain's teller, which burns the shares and sends the LayerZero message. */
  teller: Address;
  /** The source chain's share token. */
  vault: Address;
  /** The source chain's native coin, which pays the fee. */
  feeSymbol: 'FUSE' | 'ETH';
};

/** The route out of `from` into the other chain. */
export const getSoFuseBridgeRoute = (from: SoFuseChainId): SoFuseBridgeRoute =>
  from === fuse.id
    ? {
        from: fuse.id,
        to: base.id,
        fromChain: fuse,
        toChain: base,
        teller: ADDRESSES.fuse.fuseTeller,
        vault: ADDRESSES.fuse.fuseVault,
        feeSymbol: 'FUSE',
      }
    : {
        from: base.id,
        to: fuse.id,
        fromChain: base,
        toChain: fuse,
        teller: ADDRESSES.base.soFuseTeller,
        vault: ADDRESSES.base.soFuseVault,
        feeSymbol: 'ETH',
      };

/**
 * The chain the move sheet opens on: the one holding the shares, the larger holding when both do,
 * and Fuse when neither does (where every soFUSE position started).
 */
export const pickSoFuseBridgeSource = (fuseShares: bigint, baseShares: bigint): SoFuseChainId =>
  baseShares > fuseShares ? base.id : fuse.id;

/** `abi.encode(uint32 eid)`: the teller's bridge wildcard naming the destination. */
export const soFuseBridgeWildcard = (to: SoFuseChainId) =>
  encodeAbiParameters(parseAbiParameters('uint32'), [SOFUSE_LZ_EID[to]]);

/**
 * The LayerZero fee, in the source chain's native wei, for its teller to send `shares` to `to` on
 * the other chain. `_lzSend` requires `msg.value` to equal the fee exactly, so read it fresh right
 * before bridging.
 */
export const readSoFuseBridgeFee = (route: SoFuseBridgeRoute, shares: bigint, to: Address) =>
  readContract(publicClient(route.from), {
    address: route.teller,
    abi: ETHEREUM_TELLER_ABI,
    functionName: 'previewFee',
    args: [shares, to, soFuseBridgeWildcard(route.to), NATIVE_FEE_TOKEN],
  });

/** The one call that moves `shares` to `to` on the other chain, paying `fee` as value. */
export const buildSoFuseBridgeCall = (
  route: SoFuseBridgeRoute,
  shares: bigint,
  to: Address,
  fee: bigint,
): Call => ({
  to: route.teller,
  data: encodeFunctionData({
    abi: ETHEREUM_TELLER_ABI,
    functionName: 'bridge',
    args: [shares, to, soFuseBridgeWildcard(route.to), NATIVE_FEE_TOKEN, fee],
  }),
  value: fee,
});

/**
 * Whether the Safe's native balance covers the fee, keeping `reserve` (FUSE kept back for gas on
 * Fuse; nothing on Base).
 */
export const coversBridgeFee = (nativeBalance: bigint, fee: bigint, reserve = 0n): boolean =>
  nativeBalance >= fee + reserve;

/**
 * The user-facing note for a fee the wallet cannot cover. The exact fee, since rounding a tiny
 * one shows "0.000000 ETH".
 */
export const bridgeFeeShortfallCopy = (route: SoFuseBridgeRoute, fee: bigint, reserve = 0n) =>
  `You need ${formatEther(fee + reserve)} ${route.feeSymbol} on ${route.fromChain.name} in your Solid wallet for the network fee`;
