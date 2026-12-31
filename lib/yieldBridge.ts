import {
  Address,
  encodeAbiParameters,
  encodeFunctionData,
  parseAbiParameters,
  parseEther,
} from 'viem';
import { readContract } from 'viem/actions';
import { fuse } from 'viem/chains';

import { YIELD_BRIDGE_LZ_EID, YieldBridgeRoute } from '@/constants/swapChains';
import ETHEREUM_TELLER_ABI from '@/lib/abis/EthereumTeller';
import { EXPO_PUBLIC_FUSE_GAS_RESERVE } from '@/lib/config';
import { publicClient } from '@/lib/wagmi';

/**
 * A yield share moving between Fuse and Base over its vault's LayerZero teller
 * (`yieldBridgeRoute`): one call from the Safe, paying LayerZero's fee in the
 * source chain's native coin.
 */

/** What the teller takes as "pay the fee in the native coin". */
export const NATIVE_FEE_TOKEN: Address = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';

/** The teller's destination argument: the other chain's LayerZero endpoint id. */
export const yieldBridgeWildcard = (route: YieldBridgeRoute) =>
  encodeAbiParameters(parseAbiParameters('uint32'), [YIELD_BRIDGE_LZ_EID[route.dstChainId]]);

/**
 * LayerZero's fee, in the source chain's native wei, for sending `shares` to
 * `to`. `_lzSend` requires `msg.value` to equal it exactly, so it is read again
 * right before sending.
 */
export const readYieldBridgeFee = (route: YieldBridgeRoute, shares: bigint, to: Address) =>
  readContract(publicClient(route.srcChainId), {
    address: route.srcTeller,
    abi: ETHEREUM_TELLER_ABI,
    functionName: 'previewFee',
    args: [shares, to, yieldBridgeWildcard(route), NATIVE_FEE_TOKEN],
  });

/** The one call that sends `shares` to `to` on the other chain, paying `fee` as its value. */
export const buildYieldBridgeCall = (
  route: YieldBridgeRoute,
  shares: bigint,
  to: Address,
  fee: bigint,
) => ({
  to: route.srcTeller,
  data: encodeFunctionData({
    abi: ETHEREUM_TELLER_ABI,
    functionName: 'bridge',
    args: [shares, to, yieldBridgeWildcard(route), NATIVE_FEE_TOKEN, fee],
  }),
  value: fee,
});

/**
 * Native coin kept back on top of the fee: FUSE on Fuse for gas, as the deposit
 * form keeps it. Nothing on Base.
 */
export const yieldBridgeReserve = (route: YieldBridgeRoute): bigint => {
  if (route.srcChainId !== fuse.id) return 0n;
  try {
    return parseEther(EXPO_PUBLIC_FUSE_GAS_RESERVE);
  } catch {
    return 0n;
  }
};

/** Whether the Safe's native balance pays the fee and leaves the reserve. */
export const coversYieldBridgeFee = (nativeBalance: bigint, fee: bigint, reserve: bigint) =>
  nativeBalance >= fee + reserve;
