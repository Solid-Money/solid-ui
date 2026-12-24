import { useCallback, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Address, formatEther, formatUnits, zeroAddress } from 'viem';
import { getBalance } from 'viem/actions';
import { useShallow } from 'zustand/react/shallow';

import { CHAIN_NAMES } from '@/constants/chains';
import { NATIVE_SWAP_ASSETS, swapAssetKey, YieldBridgeRoute } from '@/constants/swapChains';
import { SwapFlowError, SwapFlowModel, SwapFlowStop } from '@/hooks/swap/swapFlowTypes';
import { toBaseUnits } from '@/hooks/swap/useLifiSwapInfo';
import { SWAP_PRICE_RECHECK_MS, useQuoteInput } from '@/hooks/swap/useQuoteInput';
import { findSwapAsset, useSwapAssets } from '@/hooks/swap/useSwapAssets';
import { useActivityActions } from '@/hooks/useActivityActions';
import useUser from '@/hooks/useUser';
import { UserCopyError } from '@/lib/errors/UserCopyError';
import { executeTransactions, USER_CANCELLED_TRANSACTION } from '@/lib/execute';
import { assetDisplayName } from '@/lib/swapAssets';
import { swapErrorCopy } from '@/lib/swapErrors';
import { TransactionStatus, TransactionType } from '@/lib/types';
import { SwapAsset, SwapAssetWithBalance } from '@/lib/types/lifi-swap';
import { SwapField } from '@/lib/types/swap-field';
import { generateId } from '@/lib/utils/generate-id';
import { waitForLayerzeroTransaction } from '@/lib/utils/layerzero';
import { getChain, publicClient } from '@/lib/wagmi';
import {
  buildYieldBridgeCall,
  coversYieldBridgeFee,
  readYieldBridgeFee,
  yieldBridgeReserve,
} from '@/lib/yieldBridge';
import { SwapReceipt, useSwapState } from '@/store/swapStore';
import { selectedRewardsUserId, useRewardsUpgradeStore } from '@/store/useRewardsUpgradeStore';

/** LayerZero between Fuse and Base usually delivers within a few minutes. */
const YIELD_BRIDGE_ETA_SECONDS = 3 * 60;

const priceOf = (asset: SwapAsset | undefined) =>
  asset && 'priceUsd' in asset ? (asset as SwapAssetWithBalance).priceUsd : 0;

/**
 * The swap form for a yield share moving between Fuse and Base
 * (`yieldBridgeRoute`): one for one over the vault's LayerZero teller, from the
 * user's Safe to itself on the other chain. No swap fee; the Safe pays
 * LayerZero's fee in the source chain's native coin with the call, and the user
 * operation itself stays sponsored.
 */
export function useYieldBridgeFlowModel(route: YieldBridgeRoute): SwapFlowModel {
  const { user, safeAA } = useUser();
  const { trackTransaction, updateActivity } = useActivityActions();
  const queryClient = useQueryClient();
  const [isSending, setIsSending] = useState(false);
  const { input, output, typedValue } = useSwapState(
    useShallow(state => ({
      input: state[SwapField.INPUT],
      output: state[SwapField.OUTPUT],
      typedValue: state.typedValue,
    })),
  );

  const { assets, isLoading: assetsLoading } = useSwapAssets();
  const fromAsset = useMemo(
    () => findSwapAsset(assets, input.chainId, input.currencyId),
    [assets, input.chainId, input.currencyId],
  );
  const toAsset = useMemo(
    () => findSwapAsset(assets, output.chainId, output.currencyId),
    [assets, output.chainId, output.currencyId],
  );
  const native = NATIVE_SWAP_ASSETS[route.srcChainId];
  const nativePrice = useMemo(
    () =>
      priceOf(
        assets.find(
          asset =>
            swapAssetKey(asset) ===
            swapAssetKey({ chainId: route.srcChainId, address: zeroAddress }),
        ),
      ),
    [assets, route.srcChainId],
  );

  const fromName = fromAsset ? assetDisplayName(fromAsset) : route.name;
  const toName = toAsset ? assetDisplayName(toAsset) : route.name;
  const srcName = CHAIN_NAMES[route.srcChainId] ?? 'this network';
  const dstName = CHAIN_NAMES[route.dstChainId] ?? 'the other network';
  const decimals = fromAsset?.decimals ?? 6;

  const fromBalance =
    fromAsset && 'balanceRaw' in fromAsset
      ? (fromAsset as SwapAssetWithBalance).balanceRaw
      : assetsLoading
        ? undefined
        : 0n;
  const fromAmount = useMemo(() => toBaseUnits(typedValue, fromAsset), [typedValue, fromAsset]);

  // The fee for what's typed once typing pauses, with the native coin that pays it.
  const quoteInput = useQuoteInput(SwapField.INPUT, typedValue);
  const sharesToQuote = useMemo(
    () => toBaseUnits(quoteInput.typedValue, fromAsset),
    [quoteInput.typedValue, fromAsset],
  );
  const safe = user?.safeAddress as Address | undefined;
  const canQuote = !!safe && !!fromAsset && !!toAsset && !!sharesToQuote;
  const queryKey = useMemo(
    () => [
      'swap-yield-bridge-fee',
      route.srcChainId,
      route.dstChainId,
      route.srcShare,
      sharesToQuote?.toString(),
      safe,
    ],
    [route.srcChainId, route.dstChainId, route.srcShare, sharesToQuote, safe],
  );

  const {
    data: quote,
    error: quoteFailure,
    isFetching,
    refetch,
  } = useQuery({
    queryKey,
    enabled: canQuote,
    queryFn: async () => {
      const [fee, nativeBalance] = await Promise.all([
        readYieldBridgeFee(route, sharesToQuote!, safe!),
        getBalance(publicClient(route.srcChainId), { address: safe! }),
      ]);
      return { fee, nativeBalance, shares: sharesToQuote! };
    },
    refetchInterval: SWAP_PRICE_RECHECK_MS,
    staleTime: SWAP_PRICE_RECHECK_MS / 2,
    retry: 1,
  });

  const isQuoting = canQuote && (quoteInput.pending || (isFetching && !quote));
  const reserve = yieldBridgeReserve(route);
  const typed = Number(typedValue) || 0;
  // One for one: every share sent arrives.
  const toAmount = quote && !isQuoting ? Number(formatUnits(quote.shares, decimals)) : undefined;
  const fromUsd = priceOf(fromAsset) > 0 ? typed * priceOf(fromAsset) : undefined;
  const feeUsd =
    quote && nativePrice > 0 ? Number(formatEther(quote.fee)) * nativePrice : undefined;

  const error = useMemo((): SwapFlowError | undefined => {
    if (!typedValue) return undefined;
    if (fromBalance !== undefined && fromAmount !== undefined && fromBalance < fromAmount) {
      return {
        code: 'NOT_ENOUGH_BALANCE',
        copy: swapErrorCopy('NOT_ENOUGH_BALANCE', { from: fromName }),
      };
    }
    if (canQuote && quoteFailure && !quoteInput.pending) {
      return { code: 'QUOTE_UNAVAILABLE', copy: swapErrorCopy('QUOTE_UNAVAILABLE') };
    }
    if (quote && !coversYieldBridgeFee(quote.nativeBalance, quote.fee, reserve)) {
      return {
        code: 'NOT_ENOUGH_GAS_MONEY',
        // The exact amount: rounding a tiny ETH fee shows "0.000000 ETH".
        copy: swapErrorCopy('NOT_ENOUGH_GAS_MONEY', {
          gasMoney: `${formatEther(quote.fee + reserve)} ${native.symbol}`,
          network: srcName,
        }),
      };
    }
    return undefined;
  }, [
    typedValue,
    fromBalance,
    fromAmount,
    fromName,
    canQuote,
    quoteFailure,
    quoteInput.pending,
    quote,
    reserve,
    native.symbol,
    srcName,
  ]);

  const recheck = useCallback(async () => {
    const { data: fresh, isError } = await refetch();
    return !isError && !!fresh;
  }, [refetch]);

  const execute = useCallback(async (): Promise<SwapReceipt | undefined> => {
    if (!quote || !fromAsset || !toAsset) throw new SwapFlowStop('QUOTE_UNAVAILABLE');
    if (!user?.safeAddress || !user.suborgId || !user.signWith)
      throw new UserCopyError('Your wallet is not ready. Reopen the swap and try again.');
    const chain = getChain(route.srcChainId);
    if (!chain) throw new UserCopyError('This network is not supported for swaps yet.');

    const accountSession = useRewardsUpgradeStore.getState().session;
    const assertAccount = async () => {
      if (
        selectedRewardsUserId() !== user.userId ||
        useRewardsUpgradeStore.getState().session !== accountSession
      )
        throw new UserCopyError('Account changed. Reopen the swap for the selected account.');
    };

    const owner = user.safeAddress as Address;
    const shares = quote.shares;
    setIsSending(true);
    try {
      // LayerZero takes exactly the fee as the call's value, so it's read again now.
      const [fee, nativeBalance] = await Promise.all([
        readYieldBridgeFee(route, shares, owner),
        getBalance(publicClient(route.srcChainId), { address: owner }),
      ]);
      if (!coversYieldBridgeFee(nativeBalance, fee, reserve)) {
        queryClient.setQueryData(queryKey, { fee, nativeBalance, shares });
        throw new SwapFlowStop('NOT_ENOUGH_GAS_MONEY');
      }

      const sent = formatUnits(shares, decimals);
      const clientTxId = generateId();
      const smartAccountClient = await safeAA(chain, user.suborgId, user.signWith);
      const result = await trackTransaction(
        {
          type: TransactionType.BRIDGE,
          clientTxId,
          title: `Move ${route.name} to ${dstName}`,
          shortTitle: `${route.name} → ${dstName}`,
          amount: sent,
          symbol: fromAsset.symbol,
          chainId: route.srcChainId,
          fromAddress: owner,
          toAddress: owner,
          metadata: {
            description: `Move ${sent} ${fromAsset.symbol} from ${srcName} to ${dstName}`,
            fee: fee.toString(),
            feeSymbol: native.symbol,
            tokenAddress: route.srcShare,
            tokenDecimals: String(decimals),
            dstChainId: route.dstChainId,
          },
        },
        onUserOpHash =>
          executeTransactions(
            smartAccountClient,
            [buildYieldBridgeCall(route, shares, owner, fee)],
            'Swap failed',
            chain,
            onUserOpHash,
            assertAccount,
          ),
      );

      if (result === USER_CANCELLED_TRANSACTION) return undefined;
      const { transaction, transactionHash } = result;
      if (!transactionHash || transaction?.status !== 'success') {
        // Nothing was sent, so no delivery will ever settle the row: it fails here.
        updateActivity(clientTxId, { status: TransactionStatus.FAILED });
        throw new Error('Swap has not been confirmed');
      }

      queryClient.invalidateQueries({ queryKey: ['balance'] });
      queryClient.invalidateQueries({ queryKey: ['tokenBalances'] });
      queryClient.invalidateQueries({ queryKey: ['swap-fuse-balances'] });

      // Followed in the background, so the screen can close: the activity reads processing
      // until LayerZero delivers, then done. If the waiter gives up first the shares are still
      // in flight, and the activity stays processing.
      void waitForLayerzeroTransaction(transactionHash)
        .then(() => {
          updateActivity(clientTxId, {
            status: TransactionStatus.SUCCESS,
            metadata: { layerzeroDeliveredAt: new Date().toISOString() },
          });
          queryClient.invalidateQueries({ queryKey: ['balance'] });
          queryClient.invalidateQueries({ queryKey: ['tokenBalances'] });
          queryClient.invalidateQueries({ queryKey: ['swap-fuse-balances'] });
        })
        .catch(lzError =>
          console.warn('Yield move: LayerZero delivery not confirmed yet', lzError),
        );

      return {
        kind: 'bridging',
        fromAmount: Number(sent),
        fromName,
        toAmount: Number(sent),
        toName,
        toAsset,
        feeUsd: nativePrice > 0 ? Number(formatEther(fee)) * nativePrice : undefined,
        completedAt: Date.now(),
        transactionHash,
        fromChainId: route.srcChainId,
        toChainId: route.dstChainId,
        clientTxId,
        layerzero: true,
      };
    } catch (error: any) {
      if (error === USER_CANCELLED_TRANSACTION) return undefined;
      const message = error?.message?.toLowerCase() || '';
      if (
        message.includes('user cancelled') ||
        message.includes('user denied') ||
        message.includes('user rejected')
      )
        return undefined;
      throw error;
    } finally {
      setIsSending(false);
    }
  }, [
    quote,
    fromAsset,
    toAsset,
    user,
    route,
    reserve,
    queryClient,
    queryKey,
    decimals,
    safeAA,
    trackTransaction,
    updateActivity,
    dstName,
    srcName,
    native.symbol,
    fromName,
    toName,
    nativePrice,
  ]);

  return {
    route: 'bridge',
    isLegacyPair: false,
    fromAsset,
    toAsset,
    fromBalance,
    // The fee is paid in the native coin, not the share, so the whole balance can go.
    maxValue: fromAsset && fromBalance ? formatUnits(fromBalance, fromAsset.decimals) : undefined,
    typedValue,
    toAmount,
    fromUsd,
    toUsd: toAmount !== undefined && priceOf(toAsset) > 0 ? toAmount * priceOf(toAsset) : fromUsd,
    rate: toAmount !== undefined && typed > 0 ? 1 : undefined,
    feeUsd,
    feePercentage: feeUsd !== undefined && fromUsd ? feeUsd / fromUsd : undefined,
    feeFootnote: quote
      ? `Network fee of ${formatEther(quote.fee)} ${native.symbol}, paid from your wallet on ${srcName}. No swap fee.`
      : undefined,
    etaSeconds: YIELD_BRIDGE_ETA_SECONDS,
    isCrossChain: true,
    isQuoting,
    error,
    canReview: !!typedValue && !!quote && !isQuoting && !error && toAmount !== undefined,
    isSending,
    recheck,
    execute,
  };
}
