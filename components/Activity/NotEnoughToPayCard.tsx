import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Address } from 'viem';
import { fuse } from 'viem/chains';

import { useMovableHoldings } from '@/components/Card/CardFund/WirexMoveFromWallet';
import CardSplitNote from '@/components/Card/CardSplitNote';
import WirexCardFundModal from '@/components/Card/WirexCardFundModal';
import RenderTokenIcon from '@/components/RenderTokenIcon';
import { Text } from '@/components/ui/text';
import { USDC_STARGATE } from '@/constants/addresses';
import { homeLinkParamsFor } from '@/constants/homeLinkParams';
import { SWAP_MODAL } from '@/constants/modals';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useDeclineSpendable } from '@/hooks/useDeclineSpendable';
import { useEuroSpendEnablement } from '@/hooks/useEuroSpendEnablement';
import { useUnreachableBaseBalance } from '@/hooks/useUnreachableBaseBalance';
import { useUnusableEurc } from '@/hooks/useUnusableEurc';
import { track } from '@/lib/analytics';
import { showErrorToast } from '@/lib/errors';
import getTokenIcon from '@/lib/getTokenIcon';
import { CardTransaction } from '@/lib/types';
import { SwapField } from '@/lib/types/swap-field';
import {
  chooseDeclineFix,
  DeclineFix,
  formatCardCurrency,
  roundUpShortfall,
  shortfallOf,
} from '@/lib/utils/cardCurrency';
import { swapAmountFor } from '@/lib/utils/cardFundMove';
import { useSwapState } from '@/store/swapStore';

/**
 * How often the live balance is re-read while the payment is still not covered — long enough not
 * to poll a chain read hard, short enough that "You now have €25.00 available" lands while the
 * cardholder is still at the till.
 */
const UNCOVERED_POLL_MS = 15_000;

// Figma 28823:9353 — exact pixel sizes, as everywhere on this screen: the Tailwind
// scale is remapped on native and the design asks for the same sizes on every platform.
const ROW_LABEL = 'text-[15px] font-normal text-white/70';
const ROW_VALUE = 'text-[15px] font-medium text-white';
const PRIMARY_BUTTON =
  'w-full items-center justify-center rounded-full bg-white py-3 active:scale-[0.98] active:opacity-80 disabled:opacity-60 web:hover:opacity-90';
const SECONDARY_BUTTON =
  'w-full items-center justify-center rounded-full bg-white/10 py-3 active:scale-[0.98] active:opacity-80 web:hover:bg-white/15';

/** "0.5", "0.0123" — a holding in its own units, to four places. */
const tokenAmount = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 4 });

interface NotEnoughToPayCardProps {
  transaction: CardTransaction;
}

/**
 * "Not enough to pay" — the gap a Wirex payment was declined for, and the one button that closes
 * it (Figma 28823:9338, 28826:9271).
 *
 * The decline push opens this receipt, and the receipt is where the fix lives: there is no
 * separate sheet. It names the payment and what the active spend mode can cover now, and
 * refreshes the figures while the cardholder is still short.
 *
 * The fix is decided here, from what the cardholder holds now, rather than read off the push: the
 * receipt is also reached from the activity list, and what they hold may have changed since the
 * push went out. The order is the push's — see `chooseDeclineFix`.
 *
 * Once the balance covers the payment the buttons give way to "Ask the shop to try again", which
 * is the only thing left to do.
 */
const NotEnoughToPayCard = ({ transaction }: NotEnoughToPayCardProps) => {
  const [isFundOpen, setIsFundOpen] = useState(false);
  const [covered, setCovered] = useState(false);
  // Base was just turned on from this receipt and the balance is being re-read. Held for that read
  // only: the fix is worked out again from what Base still cannot reach — nothing, once it is on —
  // while the balance above is still the one read before, which would flash Swap or Add funds at a
  // cardholder who is done. Once the read lands, the receipt says what that balance says.
  const [turnedOnBase, setTurnedOnBase] = useState(false);

  const { mode, figuresFor, refetchCash } = useDeclineSpendable({
    refetchInterval: covered ? undefined : UNCOVERED_POLL_MS,
  });
  const { eurc } = useUnusableEurc();
  const unreachableBase = useUnreachableBaseBalance();
  const baseSpend = useEuroSpendEnablement();
  const router = useRouter();
  const { swappable } = useMovableHoldings();

  const figures = useMemo(() => figuresFor(transaction), [transaction, figuresFor]);
  const { payment, available, comparable } = figures;
  const isCovered = !!comparable && comparable.available >= comparable.payment;

  useEffect(() => {
    setCovered(isCovered);
  }, [isCovered]);

  const shortfall = comparable ? shortfallOf(comparable) : undefined;
  const comparisonCurrency = comparable?.currency ?? payment.currency;
  // A swap or top-up funds the cash path, including when Smart has more credit than cash.
  const cash = mode === 'smart' ? figures.cashComparable : comparable;
  const cashShortfall = cash ? shortfallOf(cash) : undefined;
  const target = cashShortfall !== undefined ? roundUpShortfall(cashShortfall) : undefined;
  const rateToUsd = cash?.rateToUsd ?? 1;
  const holding = swappable[0];

  const fix: DeclineFix =
    mode === 'credit'
      ? 'view_spend_mode'
      : chooseDeclineFix({
          payment,
          merchantCurrency: transaction.currency,
          unusableEurc: eurc,
          unreachableBaseUsd: unreachableBase.usd,
          paymentUsd: cash ? cash.payment * rateToUsd : undefined,
          swapValueUsd: holding?.valueUSD,
          shortfallUsd: cashShortfall !== undefined ? cashShortfall * rateToUsd : undefined,
        });

  // Once per receipt, and only once the live figure is in, so `covered` means what it says.
  const viewedRef = useRef(false);
  useEffect(() => {
    if (viewedRef.current || !available) return;
    viewedRef.current = true;
    track(TRACKING_EVENTS.CARD_DECLINE_FIX_VIEWED, {
      transaction_id: transaction.id,
      fix,
      covered: isCovered,
      currency: comparisonCurrency,
      shortfall,
    });
  }, [available, fix, isCovered, comparisonCurrency, shortfall, transaction.id]);

  const trackPress = useCallback(
    (button: DeclineFix) =>
      track(TRACKING_EVENTS.CARD_DECLINE_FIX_PRESSED, {
        transaction_id: transaction.id,
        fix,
        button,
        currency: comparisonCurrency,
        shortfall,
      }),
    [fix, comparisonCurrency, shortfall, transaction.id],
  );

  const openAddFunds = useCallback(() => {
    trackPress('add_funds');
    setIsFundOpen(true);
  }, [trackPress]);

  const openSpendMode = () => {
    trackPress('view_spend_mode');
    router.navigate({ pathname: '/', params: homeLinkParamsFor({ kind: 'spend-mode' }) });
  };

  // Opens Main currency, where the one-time approval that lets the card pay with EURC is.
  const turnOnEuro = useCallback(() => {
    trackPress('turn_on_euro');
    router.push(path.CARD_MAIN_CURRENCY);
  }, [router, trackPress]);

  // Turned on right here: one passkey prompt, then the balance is re-read at once rather than on
  // the next poll. Tracked on the press, while `fix` is still the one the cardholder tapped.
  const turnOnBase = useCallback(async () => {
    trackPress('turn_on_base');
    try {
      if (!(await baseSpend.enableAsync('declined_receipt'))) return;
      setTurnedOnBase(true);
      try {
        await refetchCash();
      } finally {
        setTurnedOnBase(false);
      }
    } catch (error) {
      void showErrorToast(error, { action: 'card_settings' });
    }
  }, [baseSpend, refetchCash, trackPress]);

  const swapUsd = (target ?? 0) * rateToUsd;
  const swapInput = holding ? swapAmountFor(swapUsd, holding) : undefined;

  const openSwap = useCallback(() => {
    if (!holding) return;
    trackPress('swap');
    const { selectCurrency, resetForm, typeInput, setModal } = useSwapState.getState().actions;
    // The same pair "Move from wallet › Swap first" opens: into USDC on Fuse, which the card
    // spends the moment it lands.
    selectCurrency(SwapField.INPUT, holding.tokenAddress as Address, holding.chainId);
    selectCurrency(SwapField.OUTPUT, USDC_STARGATE, fuse.id);
    resetForm();
    if (swapInput) typeInput(SwapField.INPUT, swapInput);
    setModal(SWAP_MODAL.OPEN_FORM);
  }, [holding, swapInput, trackPress]);

  // What "Move from wallet" starts at: the gap, rounded up, in the dollars it moves.
  const suggestedAmountUsd = target ? Math.ceil(target * rateToUsd) : undefined;

  const currency = cash?.currency ?? payment.currency;

  return (
    <View className="gap-3 rounded-[20px] border border-white/[0.12] bg-card p-4">
      <Text className="text-[17px] font-semibold text-white">Not enough to pay</Text>

      <View className="flex-row items-start justify-between">
        <Text className={ROW_LABEL}>Payment</Text>
        <Text className={ROW_VALUE}>{formatCardCurrency(payment.amount, payment.currency)}</Text>
      </View>
      <View className="flex-row items-start justify-between">
        <Text className={ROW_LABEL}>Available to spend</Text>
        <Text className={ROW_VALUE}>
          {available ? formatCardCurrency(available.amount, available.currency) : '—'}
        </Text>
      </View>
      {/* A payment above Available to spend declines even when two networks hold more together. */}
      {!isCovered && <CardSplitNote />}

      {isCovered && available ? (
        <Text className="text-center text-[14px] text-white/60">
          {`You now have ${formatCardCurrency(available.amount, available.currency)} available. Ask the shop to try again.`}
        </Text>
      ) : turnedOnBase ? (
        // Only while the re-read is in flight; still short after it, and the fixes come back.
        <Text className="text-center text-[14px] text-white/60">
          Your card can now use your Base balance. Checking your balance…
        </Text>
      ) : fix === 'view_spend_mode' ? (
        <>
          <Pressable accessibilityRole="button" className={PRIMARY_BUTTON} onPress={openSpendMode}>
            <Text className="text-[16px] font-semibold text-black">View spend mode</Text>
          </Pressable>
          <Text className="text-center text-[14px] text-white/60">
            Add eligible collateral to increase your available credit.
          </Text>
        </>
      ) : available ? (
        <>
          {fix === 'swap' && holding ? (
            <>
              <View className="h-px w-full bg-white/10" />
              <View className="flex-row items-center gap-3">
                <RenderTokenIcon
                  tokenIcon={getTokenIcon({
                    logoUrl: holding.logoUrl,
                    tokenSymbol: holding.symbol,
                  })}
                  size={36}
                  tokenName={holding.symbol}
                />
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="text-[15px] font-medium text-white">
                    {`You have ${tokenAmount(holding.amount)} ${holding.symbol} (${formatCardCurrency(
                      Math.floor(holding.valueUSD / rateToUsd),
                      currency,
                      { trimWhole: true },
                    )})`}
                  </Text>
                  <Text className="text-[13px] text-white/70">
                    Swap some to USDC and your card can use it right away.
                  </Text>
                </View>
              </View>
              <Pressable accessibilityRole="button" className={PRIMARY_BUTTON} onPress={openSwap}>
                <Text className="text-[16px] font-semibold text-black">
                  {target
                    ? `Swap ${formatCardCurrency(target, currency, { trimWhole: true })} of ${holding.symbol}`
                    : `Swap ${holding.symbol}`}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                className={SECONDARY_BUTTON}
                onPress={openAddFunds}
              >
                <Text className="text-[16px] font-semibold text-white">Add funds instead</Text>
              </Pressable>
            </>
          ) : fix === 'turn_on_base' ? (
            <>
              <Text className="text-[13px] text-white/70">
                {`Your ${formatCardCurrency(Math.floor(unreachableBase.usd / rateToUsd), currency, {
                  trimWhole: true,
                })} on Base can't be used by your card until you turn it on.`}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: baseSpend.isEnabling, busy: baseSpend.isEnabling }}
                className={PRIMARY_BUTTON}
                disabled={baseSpend.isEnabling}
                onPress={() => void turnOnBase()}
              >
                {baseSpend.isEnabling ? (
                  <ActivityIndicator color="#000000" />
                ) : (
                  <Text className="text-[16px] font-semibold text-black">
                    Let your card use your Base balance
                  </Text>
                )}
              </Pressable>
            </>
          ) : fix === 'turn_on_euro' ? (
            <Pressable accessibilityRole="button" className={PRIMARY_BUTTON} onPress={turnOnEuro}>
              <Text className="text-[16px] font-semibold text-black">
                Let your card pay with EURC
              </Text>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" className={PRIMARY_BUTTON} onPress={openAddFunds}>
              <Text className="text-[16px] font-semibold text-black">Add funds</Text>
            </Pressable>
          )}
          <Text className="text-center text-[14px] text-white/60">
            Then ask the shop to try your card again.
          </Text>
        </>
      ) : null}

      <WirexCardFundModal
        isOpen={isFundOpen}
        onOpenChange={setIsFundOpen}
        suggestedAmountUsd={suggestedAmountUsd}
      />
    </View>
  );
};

export default NotEnoughToPayCard;
