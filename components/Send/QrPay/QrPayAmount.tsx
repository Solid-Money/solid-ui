import { useState } from 'react';
import { ActivityIndicator, Platform, TextInput, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { formatUnits } from 'viem';

import { MerchantCard } from '@/components/Send/QrPay/QrPayRail';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { SEND_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import useDebounce from '@/hooks/useDebounce';
import {
  qrPayQuoteQuery,
  useQrPayConfig,
  useQrPayQuote,
  useQrPayScanAgain,
  useQrPaySources,
} from '@/hooks/useQrPay';
import { track } from '@/lib/analytics';
import {
  formatCoin,
  heldCoins,
  isQuotableLocalAmount,
  joinCoins,
  pickQrPaySource,
  quoteSecondsLeft,
  sanitizeLocalAmountInput,
  toUsdcWei,
  USDC_DECIMALS,
} from '@/lib/qrPay';
import { asTransfiError, TRANSFI_ERROR_CODE, TransfiError } from '@/lib/transfiErrors';
import { cn } from '@/lib/utils';
import { useQrPayStore } from '@/store/useQrPayStore';
import { useSendStore } from '@/store/useSendStore';

import type { QrPayQuote } from '@/lib/types';
import type { TextInputProps } from 'react-native';

/** As cash-out quotes: the dollar cost is asked for once typing settles. */
const QUOTE_DEBOUNCE_MS = 500;
/** A quote with less left than this is fetched again before Review shows it. */
const MIN_QUOTE_SECONDS_FOR_REVIEW = 20;
const MESSAGE_ID = 'qr-pay-amount-message';

const amountFieldA11y = (error: string | undefined): Partial<TextInputProps> =>
  Platform.OS === 'web'
    ? ({
        'aria-invalid': Boolean(error),
        'aria-describedby': MESSAGE_ID,
      } as Partial<TextInputProps>)
    : { accessibilityHint: error };

/**
 * Scan to Pay, static codes: the amount the merchant asked for, typed in their
 * currency — the till says Rp 50.000, not 3.12 USDC — with what it costs in
 * USDC or USDT once typing settles.
 */
export const QrPayAmount = () => {
  const queryClient = useQueryClient();
  const setModal = useSendStore(state => state.setModal);
  const decode = useQrPayStore(state => state.decode);
  const amount = useQrPayStore(state => state.localAmount);
  const setAmount = useQrPayStore(state => state.setLocalAmount);
  const setQuote = useQrPayStore(state => state.setQuote);
  const scanAgain = useQrPayScanAgain();

  const currency = decode?.currency ?? '';
  const { data: config } = useQrPayConfig();
  const country = config?.currencies.find(entry => entry.currency === currency)?.country;
  const sources = useQrPaySources(config?.chains);
  const loadingBalance = sources.some(source => source.balanceWei === undefined);
  const totalWei = sources.reduce((sum, source) => sum + (source.balanceWei ?? 0n), 0n);

  const debounced = useDebounce(amount, QUOTE_DEBOUNCE_MS);
  const {
    data: quote,
    isFetching,
    error: quoteError,
  } = useQrPayQuote(decode?.decodeId, debounced, Boolean(decode));

  const settled = amount === debounced;
  const isCurrent = quote != null && Number(quote.localAmount) === Number(amount);
  const live = isCurrent && settled ? quote : undefined;
  const refused = quoteError instanceof TransfiError && settled ? quoteError : undefined;
  // The decode behind the price is gone (it lives ten minutes): only a fresh
  // scan of the code can price it again.
  const decodeExpired = refused?.code === TRANSFI_ERROR_CODE.QR_PAY_QUOTE_EXPIRED;
  const fieldError =
    refused && (refused.action === 'adjust_amount' || refused.action === 'change_payment_method')
      ? refused.message
      : undefined;
  const failure =
    quoteError && settled && !fieldError ? asTransfiError(quoteError).message : undefined;
  const pending =
    isQuotableLocalAmount(amount) && !quoteError && (!settled || isFetching || !isCurrent);

  // The coin this price would be paid in; the ones it could be while none covers it.
  const liveWei = toUsdcWei(live?.usdcAmount);
  const livePick = liveWei === undefined ? undefined : pickQrPaySource(sources, liveWei);
  const payCoin =
    livePick?.status === 'covered' ? livePick.source.symbol : joinCoins(heldCoins(sources), 'or');

  const [checking, setChecking] = useState(false);
  const canReview = !!live && !pending && !fieldError && !failure && !checking;

  const handleReview = async () => {
    if (!canReview || !decode) return;
    const { decodeId } = decode;
    setChecking(true);
    try {
      // The price on screen may be close to running out; Review counts down
      // from a fresh one rather than open on a few seconds.
      let reviewed: QrPayQuote = live;
      if (quoteSecondsLeft(live.expiresAt) < MIN_QUOTE_SECONDS_FOR_REVIEW) {
        reviewed = await queryClient.fetchQuery({
          ...qrPayQuoteQuery(decodeId, amount),
          staleTime: 0,
        });
        // Priced for what was on screen when Review was pressed: if the amount
        // was changed, or the code left, meanwhile, this price is for nothing.
        const now = useQrPayStore.getState();
        if (now.decode?.decodeId !== decodeId || now.localAmount !== amount) return;
      }
      setQuote(reviewed);
      track(TRACKING_EVENTS.QR_PAY_AMOUNT_SUBMITTED, {
        currency,
        local_amount: Number(amount),
        usdc_amount: Number(reviewed.usdcAmount),
      });
      setModal(SEND_MODAL.OPEN_QR_PAY_REVIEW);
    } catch {
      // Shown through the quote query's error state.
    } finally {
      setChecking(false);
    }
  };

  if (!decode) return null;

  return (
    <View className="gap-6">
      <MerchantCard
        merchantName={decode.merchantName}
        currency={currency}
        rail={decode.rail}
        country={country}
      />

      <View className="gap-2.5">
        <Text className="text-base font-medium opacity-70">Amount to pay</Text>
        <View
          className={cn(
            'h-[80px] flex-row items-center gap-3 overflow-hidden rounded-2xl border bg-card pl-4 pr-3',
            fieldError ? 'border-warning' : 'border-transparent',
          )}
        >
          <View className="min-w-0 flex-1">
            <TextInput
              accessibilityLabel={`Amount in ${currency}`}
              {...amountFieldA11y(fieldError)}
              value={amount}
              onChangeText={text => setAmount(sanitizeLocalAmountInput(text, currency))}
              keyboardType={currency === 'IDR' || currency === 'VND' ? 'number-pad' : 'decimal-pad'}
              placeholder="0"
              placeholderTextColor="rgba(255,255,255,0.5)"
              autoFocus
              className="w-full p-0 text-3xl font-semibold text-white web:outline-none"
              style={{ fontFamily: 'MonaSans_600SemiBold' }}
            />
          </View>
          <View className="h-12 shrink-0 flex-row items-center rounded-full bg-white/10 px-4">
            <Text className="text-lg font-semibold text-white">{currency}</Text>
          </View>
        </View>
        <Text
          nativeID={MESSAGE_ID}
          aria-live="polite"
          className={cn('text-sm', fieldError ? 'text-warning' : 'text-white/70')}
        >
          {fieldError ??
            (loadingBalance
              ? 'Loading balance…'
              : `Balance ${formatCoin(formatUnits(totalWei, USDC_DECIMALS), joinCoins(heldCoins(sources)))}`)}
        </Text>
      </View>

      <View className="min-h-[72px] justify-center gap-1 rounded-2xl bg-card p-4">
        <Text className="text-sm text-white/70">You pay</Text>
        {live ? (
          <Text className="text-2xl font-semibold text-brand">
            ≈ {formatCoin(live.usdcAmount, payCoin)}
          </Text>
        ) : pending ? (
          <View className="flex-row items-center gap-2">
            <ActivityIndicator size="small" color="#94F27F" />
            <Text className="text-sm text-white/70">Getting the price…</Text>
          </View>
        ) : fieldError ? (
          <Text className="text-2xl font-semibold text-muted-foreground">— {payCoin}</Text>
        ) : (
          <Text className="text-sm text-white/70">Enter the amount the merchant asked for.</Text>
        )}
        {failure ? <Text className="text-sm text-destructive">{failure}</Text> : null}
      </View>

      <View className="gap-3">
        {decodeExpired ? (
          <Button variant="secondary" className="h-12 rounded-2xl" onPress={scanAgain}>
            <Text className="text-base font-semibold">Scan the code again</Text>
          </Button>
        ) : null}
        <Button
          variant="brand"
          className="h-12 rounded-xl"
          size="lg"
          disabled={!canReview}
          onPress={handleReview}
        >
          <Text className="text-base font-bold text-black">
            {pending || checking ? 'Getting price…' : 'Review'}
          </Text>
        </Button>
      </View>
    </View>
  );
};

export default QrPayAmount;
