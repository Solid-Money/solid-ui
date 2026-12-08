import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import * as Sentry from '@sentry/react-native';
import { Address, formatUnits } from 'viem';
import { useShallow } from 'zustand/react/shallow';

import InfoError from '@/assets/images/info-error';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { SWAP_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useLifiSwapCallback } from '@/hooks/swap/useLifiSwapCallback';
import { useLifiSwapInfo } from '@/hooks/swap/useLifiSwapInfo';
import useUser from '@/hooks/useUser';
import { track } from '@/lib/analytics';
import { LifiSwapApiError } from '@/lib/api/lifi-swap';
import { getAsset } from '@/lib/assets';
import { getUserErrorMessage } from '@/lib/errors/classify';
import { sanitizeTechnicalMessage } from '@/lib/errors/sanitize';
import { swapErrorButtonLabel, swapErrorCodeOf, swapErrorCopy } from '@/lib/swapErrors';
import { lifiPriceImpact } from '@/lib/utils/swap/lifi';
import { warningSeverity } from '@/lib/utils/swap/prices';
import { useSwapState } from '@/store/swapStore';
import { selectedRewardsUserId, useRewardsUpgradeStore } from '@/store/useRewardsUpgradeStore';
import { useUserState } from '@/store/userStore';

import type { TrackedLifiSwapPurpose } from '@/store/lifiSwapStore';

const LifiSwapButton = ({
  purpose,
  isConfirming = false,
  onConfirmingChange,
}: {
  purpose?: TrackedLifiSwapPurpose;
  isConfirming?: boolean;
  onConfirmingChange?: (busy: boolean) => void;
}) => {
  const executing = useRef(false);
  const operationSession = useRef<number | undefined>(undefined);
  const [submissionError, setSubmissionError] = useState<string>();
  const isMoveToBase = purpose === 'card_assets';
  const { isExpertMode } = useUserState();
  const { user } = useUser();

  const { typedValue, resetForm, setModal, setTransaction } = useSwapState(
    useShallow(state => ({
      typedValue: state.typedValue,
      resetForm: state.actions.resetForm,
      setModal: state.actions.setModal,
      setTransaction: state.actions.setTransaction,
    })),
  );
  const {
    fromAsset,
    toAsset,
    quote,
    isQuoting,
    quoteError,
    quoteErrorCode,
    inputError,
    inputErrorCode,
    refreshQuote,
  } = useLifiSwapInfo();
  const { swap, isSending } = useLifiSwapCallback();

  useEffect(() => {
    setSubmissionError(undefined);
  }, [typedValue, fromAsset, toAsset, user?.userId]);

  // No USD figure means no impact figure; don't block on it.
  const priceImpact = lifiPriceImpact(quote);
  const severity = priceImpact ? warningSeverity(priceImpact) : 0;
  const priceImpactTooHigh = severity > 3 && !isExpertMode;

  const trackingProps = useMemo(
    () => ({
      user_id: user?.userId,
      safe_address: user?.safeAddress,
      trade_type: 'lifi',
      input_currency: fromAsset?.symbol,
      output_currency: toAsset?.symbol,
      from_chain_id: fromAsset?.chainId,
      to_chain_id: toAsset?.chainId,
      input_amount: typedValue,
    }),
    [user?.userId, user?.safeAddress, fromAsset, toAsset, typedValue],
  );

  const handleSwap = useCallback(async () => {
    if (executing.current || !quote) return;
    executing.current = true;
    onConfirmingChange?.(true);
    setSubmissionError(undefined);
    operationSession.current = useRewardsUpgradeStore.getState().session;

    try {
      // The quote on screen can be a refresh old, and LI.FI's calldata expires.
      // Sign the fresh one, unless it now pays less than the old one promised.
      const fresh = await refreshQuote();
      if (!fresh) {
        Sentry.addBreadcrumb({
          message: 'LI.FI quote moved before signing',
          category: 'swap',
          level: 'info',
        });
        setSubmissionError(swapErrorCopy('PRICE_CHANGED'));
        return;
      }

      track(TRACKING_EVENTS.SWAP_INITIATED, {
        ...trackingProps,
        output_amount: formatUnits(BigInt(fresh.toAmount), fresh.toToken.decimals),
        route: fresh.steps.map(step => step.tool).join('>'),
        solid_fee_percentage: fresh.solidFee.percentage,
      });

      const result = await swap(fresh, purpose ? { purpose } : undefined);
      if (result.kind === 'cancelled') return;

      track(TRACKING_EVENTS.SWAP_COMPLETED, {
        ...trackingProps,
        output_amount: formatUnits(BigInt(fresh.toAmount), fresh.toToken.decimals),
        cross_chain: result.kind === 'bridging',
      });

      if (
        selectedRewardsUserId() !== user?.userId ||
        operationSession.current !== useRewardsUpgradeStore.getState().session
      )
        return;

      resetForm();
      if (result.kind === 'bridging') {
        setModal(SWAP_MODAL.OPEN_LIFI_STATUS);
        return;
      }
      setTransaction({
        amount: Number(formatUnits(BigInt(fresh.fromAmount), fresh.fromToken.decimals)),
        address: fresh.fromToken.address as Address,
        inputCurrencySymbol: fresh.fromToken.symbol,
        outputCurrencySymbol: fresh.toToken.symbol,
        transactionHash: result.transactionHash,
        chainId: fresh.fromChainId,
      });
      setModal(SWAP_MODAL.OPEN_TRANSACTION_STATUS);
    } catch (error: any) {
      console.error('LI.FI swap failed:', error);
      // The raw message carries the bundler URL and its API key.
      track(TRACKING_EVENTS.SWAP_FAILED, {
        ...trackingProps,
        error: sanitizeTechnicalMessage(error),
        error_code: error instanceof LifiSwapApiError ? swapErrorCodeOf(error) : 'SWAP_FAILED',
      });
      if (
        selectedRewardsUserId() === user?.userId &&
        operationSession.current === useRewardsUpgradeStore.getState().session
      ) {
        // viem's shortMessage ("Invalid parameters were provided to the RPC
        // method") is SDK text; the screen gets user copy.
        setSubmissionError(
          getUserErrorMessage(error, { action: 'swap' }) ||
            'Unable to complete the swap. Please try again.',
        );
      }
    } finally {
      executing.current = false;
      onConfirmingChange?.(false);
    }
  }, [
    quote,
    refreshQuote,
    swap,
    resetForm,
    setModal,
    setTransaction,
    user?.userId,
    trackingProps,
    purpose,
    onConfirmingChange,
  ]);

  const errorMessage =
    inputError ||
    quoteError ||
    (priceImpactTooHigh ? 'Price Impact Too High' : undefined) ||
    submissionError;

  const isBusy = isSending || isConfirming;
  const isDisabled =
    !quote || !!inputError || !!quoteError || isQuoting || isBusy || priceImpactTooHigh;

  return (
    <View>
      {errorMessage && typedValue ? <ErrorMessage message={errorMessage} /> : null}
      <Button
        className={isMoveToBase ? 'rounded-full bg-white web:hover:bg-white/90' : 'rounded-xl'}
        variant={isMoveToBase ? 'default' : 'brand'}
        size="lg"
        onPress={handleSwap}
        disabled={isDisabled}
      >
        {isBusy ? (
          <Text className="text-base font-bold">
            {isMoveToBase ? 'Confirming…' : 'Processing Transaction...'}
          </Text>
        ) : !typedValue ? (
          <Text className="text-base font-bold">Enter an amount</Text>
        ) : isQuoting ? (
          <Text className="text-base font-bold">Finding Routes...</Text>
        ) : isDisabled ? (
          // A disabled button says why, never "Swap" with a passkey icon it can't use.
          <Text className="text-base font-bold">
            {inputError && !inputErrorCode
              ? inputError
              : swapErrorButtonLabel(
                  inputErrorCode ??
                    quoteErrorCode ??
                    (priceImpactTooHigh ? 'PRICE_IMPACT_TOO_HIGH' : 'QUOTE_UNAVAILABLE'),
                  { from: fromAsset?.symbol },
                )}
          </Text>
        ) : severity > 2 && !priceImpactTooHigh ? (
          <Text className="text-base font-bold">
            {isMoveToBase ? 'Move anyway' : 'Swap Anyway'}
          </Text>
        ) : isMoveToBase ? (
          <Text className="text-base font-bold text-black">Move to Base</Text>
        ) : (
          <View className="flex-row items-center gap-2">
            <Image source={getAsset('images/security_key.png')} style={{ width: 21, height: 10 }} />
            <Text className="text-base font-bold">Swap</Text>
          </View>
        )}
      </Button>
    </View>
  );
};

const ErrorMessage = ({ message }: { message: string }) => (
  <View className="mb-3 flex-row items-center gap-2">
    <InfoError />
    <Text className="flex-shrink text-sm text-red-400">{message}</Text>
  </View>
);

export default LifiSwapButton;
