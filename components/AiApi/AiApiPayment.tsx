import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { CreditCard, Wallet } from 'lucide-react-native';

import CardBottomSheet from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet';
import {
  type CardSheetBody,
  sheetBodyInset,
} from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet.types';
import { Text } from '@/components/ui/text';
import { useBuyAiApiCredits, useSetAiApiPaymentMethod } from '@/hooks/useAiApi';
import { cn } from '@/lib/utils';

import { formatAiApiBalance, formatAiApiLimit, formatAiApiUsd } from './aiApiFormat';
import {
  billingAsset,
  canBuyCredits,
  creditsCover,
  creditsNeeded,
  defaultCreditsAmount,
  paysByCard,
  staysOnWallet,
} from './aiApiPage';
import { AI_API_BRAND, AI_API_ICON_STROKE } from './AiApiPrimitives';

import type { AiApiKeyDraft } from '@/lib/aiApiCredits';
import type { AiApiBilling, AiApiPaymentMethod } from '@/lib/types/ai-api';

/**
 * Choosing between the Wallet and card, for the sheets that offer it.
 *
 * Tapping the other one changes it for the account at once. The exception is
 * card without enough credits, which only opens the amounts: changing first
 * would stop the agents until the payment, and a payment that covers what is
 * owed changes it anyway.
 */
export const useAiApiPaymentChoice = ({
  billing,
  minimumUsd = 1,
  startBuying = false,
  draft,
  onChanged,
}: {
  billing: AiApiBilling;
  minimumUsd?: number;
  /** Open on the amounts, for "Buy credits". */
  startBuying?: boolean;
  /** The new-key form to come back to after paying. */
  draft?: AiApiKeyDraft;
  onChanged?: (method: AiApiPaymentMethod) => void;
}) => {
  const { setMethod, isChanging, changingTo } = useSetAiApiPaymentMethod();
  const { buyCredits, isOpening } = useBuyAiApiCredits();
  const byCard = paysByCard(billing);
  const canBuy = canBuyCredits(billing);
  const [buying, setBuying] = useState(startBuying && canBuy);
  const [picked, setPicked] = useState<number | null>(null);
  /** Why credits are needed first, in the backend's words. */
  const [reason, setReason] = useState<string | null>(null);
  const amountUsd = picked ?? defaultCreditsAmount(billing, minimumUsd);

  const select = async (method: AiApiPaymentMethod) => {
    if (isChanging || isOpening) return;
    setReason(null);
    if (method === (byCard ? 'card' : 'wallet')) return setBuying(false);
    if (method === 'card' && canBuy && !creditsCover(billing, minimumUsd)) return setBuying(true);

    // Its failure is already shown by the hook.
    const result = await setMethod(method).catch(() => null);
    if (result?.status === 'credits_required') {
      setReason(result.message);
      setBuying(canBuy);
    } else if (result?.status === 'changed') {
      setBuying(false);
      onChanged?.(method);
    }
  };

  const selected: AiApiPaymentMethod = byCard || buying ? 'card' : 'wallet';
  return {
    selected,
    select,
    changingTo: isChanging ? changingTo : undefined,
    isChanging,
    reason,
    canBuy,
    /** Credits have to be bought before keys work with the method on screen. */
    needsCredits: canBuy && (byCard ? (billing.credits?.shortfallUsd ?? 0) > 0 : buying),
    amountUsd,
    pickAmount: setPicked,
    buy: () => {
      if (amountUsd === null) return;
      buyCredits({
        amountUsd,
        balanceUsd: billing.credits?.balanceUsd ?? 0,
        // Unknown, not 0, when an older backend sends credits without it.
        purchasedUsd: billing.credits ? billing.credits.purchasedUsd : 0,
        draft,
      });
    },
    isOpening,
    /** What the credits are short by for card to work. */
    neededUsd: creditsNeeded(billing, minimumUsd),
    /** The amount picked would be added, and the Wallet would still pay. */
    keepsWallet: amountUsd !== null && staysOnWallet(billing, amountUsd, minimumUsd),
  };
};

type PaymentChoice = ReturnType<typeof useAiApiPaymentChoice>;

const ICON = { size: 18, color: 'white', strokeWidth: AI_API_ICON_STROKE } as const;
const WARNING = '#FFC158';
const MUTED = 'rgba(255,255,255,0.6)';

/** The two ways to pay, as radio rows. Exactly one is chosen. */
export const AiApiPaymentMethods = ({
  billing,
  choice,
  walletWarning,
}: {
  billing: AiApiBilling;
  choice: PaymentChoice;
  /** Replaces the Wallet's balance while it is short. */
  walletWarning?: string;
}) => {
  const balance = billing.credits?.balanceUsd ?? 0;
  const short = paysByCard(billing) && billing.credits.shortfallUsd > 0;
  const rows = [
    {
      method: 'wallet' as const,
      icon: <Wallet {...ICON} />,
      title: paysByCard(billing) ? 'USDC on Base' : billingAsset(billing.billingTokens),
      detail:
        walletWarning ??
        (billing.walletBalanceUsd === null
          ? 'From your Wallet'
          : `${formatAiApiUsd(billing.walletBalanceUsd)} in your Wallet`),
      warns: !!walletWarning,
    },
    {
      method: 'card' as const,
      icon: <CreditCard {...ICON} />,
      title: 'Card',
      detail:
        balance === 0 && !paysByCard(billing)
          ? 'Buy credits, then use them as you go'
          : `${formatAiApiBalance(balance)} of credits left${
              !paysByCard(billing) && choice.neededUsd > 0
                ? ` · ${formatAiApiUsd(choice.neededUsd)} more needed`
                : ''
            }`,
      warns: short,
    },
  ];

  return (
    <View accessibilityRole="radiogroup" className="gap-2">
      {rows.map(({ method, icon, title, detail, warns }) => {
        const checked = choice.selected === method;
        const busy = choice.isChanging || choice.isOpening;
        return (
          <Pressable
            key={method}
            accessibilityRole="radio"
            accessibilityState={{ checked, disabled: busy }}
            accessibilityLabel={`${title}, ${detail}`}
            disabled={busy}
            onPress={() => void choice.select(method)}
            className="flex-row items-center gap-3 rounded-[14px] border bg-[#262626] px-3.5 py-3 active:opacity-80"
            style={{ borderColor: checked ? AI_API_BRAND : 'transparent' }}
          >
            <View className="h-9 w-9 items-center justify-center rounded-full bg-[#333333]">
              {icon}
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="text-[16px] font-semibold text-white">{title}</Text>
              <Text className="text-[13px]" style={{ color: warns && checked ? WARNING : MUTED }}>
                {detail}
              </Text>
            </View>
            {choice.changingTo === method ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <View
                className="h-5 w-5 items-center justify-center rounded-full border-2"
                style={{ borderColor: checked ? AI_API_BRAND : 'rgba(255,255,255,0.3)' }}
              >
                {checked ? <View className="h-2.5 w-2.5 rounded-full bg-brand" /> : null}
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
};

/** How much credit to buy, and what buying it does. */
export const AiApiCreditAmounts = ({
  billing,
  choice,
  earnsCashback,
}: {
  billing: AiApiBilling;
  choice: PaymentChoice;
  /** Usage earns cashback today, which paying with credits would give up. */
  earnsCashback: boolean;
}) => {
  const byCard = paysByCard(billing);
  const { neededUsd, keepsWallet } = choice;
  const notEnough = choice.amountUsd !== null && choice.amountUsd < neededUsd;
  const needed = formatAiApiUsd(neededUsd);

  return (
    <View className="gap-2">
      <Text className="text-[13px] text-white/55">Credits to buy</Text>
      <View accessibilityRole="radiogroup" className="flex-row gap-2">
        {(billing.credits?.optionsUsd ?? []).map(option => {
          const checked = option === choice.amountUsd;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked, disabled: choice.isOpening }}
              disabled={choice.isOpening}
              onPress={() => choice.pickAmount(option)}
              className="flex-1 items-center justify-center rounded-full py-2.5 active:opacity-80"
              style={{ backgroundColor: checked ? '#FFFFFF' : '#262626' }}
            >
              {/* Inline, not classes: see LIMIT_LABEL in AiApiPrimitives.tsx. */}
              <Text
                className="text-[15px]"
                style={{
                  color: checked ? '#000000' : '#FFFFFF',
                  fontFamily: checked ? 'MonaSans_600SemiBold' : 'MonaSans_500Medium',
                }}
              >
                {formatAiApiLimit(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {choice.reason || notEnough ? (
        <Text className="text-[13px] leading-[18px]" style={{ color: WARNING }}>
          {choice.reason ??
            (keepsWallet
              ? `Your agents need at least ${needed} to run on credits. With this amount, you keep paying from your Wallet.`
              : `Your agents need at least ${needed} to ${byCard ? 'start again' : 'run on credits'}.`)}
        </Text>
      ) : null}
      <Text className="text-[13px] leading-[18px] text-white/50">
        You pay on Stripe’s secure page.
        {byCard || keepsWallet ? '' : ' Your agents then use your credits instead of your Wallet.'}
        {!byCard && !keepsWallet && earnsCashback
          ? ' Usage paid with credits doesn’t earn cashback.'
          : ''}
      </Text>
    </View>
  );
};

export const buyCreditsLabel = (amountUsd: number | null) =>
  amountUsd === null ? 'Buy credits' : `Buy ${formatAiApiLimit(amountUsd)} of credits`;

const PaymentBody = ({
  billing,
  minimumUsd,
  startBuying,
  earnsCashback,
  onClose,
  topPadding,
  presentation,
}: CardSheetBody &
  Omit<AiApiPaymentSheetProps, 'isOpen' | 'onOpenChange'> & {
    onClose: () => void;
  }) => {
  const choice = useAiApiPaymentChoice({
    billing,
    minimumUsd,
    startBuying,
    onChanged: method => {
      onClose();
      Toast.show({
        type: 'success',
        text1: method === 'card' ? 'You now pay with credits' : 'You now pay from your Wallet',
      });
    },
  });
  const showsAmounts = choice.canBuy && (choice.selected === 'card' || !!choice.reason);

  return (
    <View
      style={{
        paddingTop: topPadding,
        paddingHorizontal: presentation === 'modal' ? 17 : sheetBodyInset(presentation),
      }}
      className="w-full gap-4 pb-2"
    >
      <View className="gap-1.5">
        <Text className="text-[20px] font-semibold text-white">Payment method</Text>
        <Text className="text-[14px] leading-5 text-white/60">
          Your agents’ usage is paid one way at a time.
        </Text>
      </View>
      <AiApiPaymentMethods billing={billing} choice={choice} />
      {showsAmounts ? (
        <>
          <AiApiCreditAmounts billing={billing} choice={choice} earnsCashback={earnsCashback} />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: choice.isOpening || choice.isChanging }}
            disabled={choice.isOpening || choice.isChanging || choice.amountUsd === null}
            onPress={choice.buy}
            className={cn(
              'h-[52px] w-full flex-row items-center justify-center gap-2 rounded-full bg-brand active:opacity-80',
              (choice.isOpening || choice.isChanging) && 'opacity-50',
            )}
          >
            {choice.isOpening ? <ActivityIndicator size="small" color="black" /> : null}
            <Text className="text-[16px] font-bold text-black">
              {buyCreditsLabel(choice.amountUsd)}
            </Text>
          </Pressable>
        </>
      ) : choice.reason ? (
        <Text className="text-[13px] leading-[18px]" style={{ color: WARNING }}>
          {choice.reason}
        </Text>
      ) : null}
    </View>
  );
};

interface AiApiPaymentSheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  billing: AiApiBilling;
  minimumUsd?: number;
  /** Open on the amounts, for "Buy credits". */
  startBuying: boolean;
  earnsCashback: boolean;
}

/** Card or USDC, and buying credits. Reached from the dashboard's Billing. */
export const AiApiPaymentSheet = ({ isOpen, onOpenChange, ...props }: AiApiPaymentSheetProps) => (
  <CardBottomSheet
    isOpen={isOpen}
    onOpenChange={onOpenChange}
    contentKey="ai-api-payment"
    fullBleed={{ title: 'Payment method', radius: 30, backgroundColor: '#1C1C1C' }}
    designTop={28}
    designBottom={34}
    scrollable
  >
    {body => (
      <PaymentBody key={body.session} {...body} {...props} onClose={() => onOpenChange(false)} />
    )}
  </CardBottomSheet>
);
