import { useState } from 'react';
import { ActivityIndicator, Pressable, TextStyle, View } from 'react-native';
import { Percent, Wallet } from 'lucide-react-native';

import CardBottomSheet from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet';
import {
  CardSheetBody,
  sheetBodyInset,
} from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet.types';
import SheetTextInput from '@/components/Card/NewCardDetails/SpendMode/SheetTextInput';
import { Text } from '@/components/ui/text';
import { useCreateAiApiKey } from '@/hooks/useAiApi';
import { useDimension } from '@/hooks/useDimension';
import { cn } from '@/lib/utils';

import { formatAiApiRate, formatAiApiUsd } from './aiApiFormat';
import { billingAsset, formatAiApiAmount, offersCard } from './aiApiPage';
import {
  AiApiCreditAmounts,
  AiApiPaymentMethods,
  buyCreditsLabel,
  useAiApiPaymentChoice,
} from './AiApiPayment';
import { AI_API_BRAND, AI_API_ICON_STROKE, AiApiLimitOptions } from './AiApiPrimitives';

import type { AiApiKeyDraft } from '@/lib/aiApiCredits';
import type { AiApiBilling } from '@/lib/types/ai-api';

/** The limit a new key starts on — the design's pre-selected option. */
const DEFAULT_LIMIT_USD = 50;
const MAX_NAME_LENGTH = 40;

const INPUT_STYLE: TextStyle = {
  width: '100%',
  borderRadius: 14,
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.25)',
  backgroundColor: '#262626',
  paddingHorizontal: 16,
  paddingVertical: 14,
  fontSize: 16,
  fontFamily: 'MonaSans_500Medium',
  color: '#FFFFFF',
};

interface AiApiCreateKeySheetProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  limitOptions: number[];
  maxLimitUsd: number;
  cashbackRate: number;
  networkPricing?: boolean;
  billing: AiApiBilling;
  minimumUsd?: number;
  /** The key exists; its secret is handed on to be shown once. */
  onCreated: (secret: string, keyId: string) => void;
  shortfallUsd: number | null;
  onFund: () => void;
  onRefresh: () => void;
  suspended: boolean;
  /** The form as it was before leaving to buy credits. */
  initialDraft?: AiApiKeyDraft;
  /** Open on the amounts of credits: back from a payment that was cancelled. */
  startBuying?: boolean;
}

const CreateKeyBody = ({
  shortfallUsd,
  onFund,
  onRefresh,
  draft,
  setDraft,
  topPadding,
  presentation,
  limitOptions,
  maxLimitUsd,
  cashbackRate,
  networkPricing,
  billing,
  minimumUsd,
  startBuying,
  onCreated,
}: CardSheetBody &
  Omit<AiApiCreateKeySheetProps, 'isOpen' | 'onOpenChange' | 'suspended' | 'initialDraft'> & {
    draft: AiApiKeyDraft;
    setDraft: (draft: AiApiKeyDraft) => void;
  }) => {
  const { createKey, isCreating } = useCreateAiApiKey();
  const { name, limit, isCustom, customText } = draft;
  const { walletBalanceUsd, billingTokens } = billing;
  const choice = useAiApiPaymentChoice({ billing, minimumUsd, startBuying, draft });
  const withCard = choice.selected === 'card';
  // The Wallet's own checks. Card has none: short credits are bought below.
  const needsBalance = !withCard && shortfallUsd === null;
  const needsFunds = !withCard && shortfallUsd !== null && shortfallUsd > 0;
  const amount = shortfallUsd == null ? '' : formatAiApiAmount(shortfallUsd);
  const customValue = Number.parseInt(customText, 10);
  const chosenLimit = isCustom ? (Number.isFinite(customValue) ? customValue : null) : limit;
  const limitError =
    chosenLimit !== null && (chosenLimit < 1 || chosenLimit > maxLimitUsd)
      ? `Choose between $1 and $${maxLimitUsd}`
      : null;
  const canCreate = name.trim().length > 0 && chosenLimit !== null && !limitError && !isCreating;

  const isBusy = isCreating || choice.isChanging || choice.isOpening;
  const disabled =
    isBusy ||
    (choice.needsCredits ? choice.amountUsd === null : !needsBalance && !needsFunds && !canCreate);
  const submit = async () => {
    if (choice.needsCredits) return choice.buy();
    if (needsBalance) return onRefresh();
    if (needsFunds) return onFund();
    if (!canCreate || chosenLimit === null) return;
    const result = await createKey({ name: name.trim(), monthlyLimitUsd: chosenLimit }).catch(
      () => null,
    );
    if (result) onCreated(result.secret, result.key.id);
  };

  return (
    <View
      style={{
        paddingTop: topPadding,
        paddingHorizontal: presentation === 'modal' ? 17 : sheetBodyInset(presentation),
      }}
      className="w-full gap-4 pb-2"
    >
      <View className="gap-4">
        <Text className="text-[20px] font-semibold text-white">Create API key</Text>
        <Text className="text-[14px] leading-5 text-white/60">
          Give it a name so you know which agent is using it.
        </Text>
      </View>

      <View className="gap-2">
        <Text className="text-[13px] text-white/55">Name</Text>
        <SheetTextInput
          value={name}
          onChangeText={name => setDraft({ ...draft, name })}
          placeholder="My laptop"
          placeholderTextColor="rgba(255,255,255,0.35)"
          maxLength={MAX_NAME_LENGTH}
          autoCapitalize="sentences"
          returnKeyType="done"
          selectionColor={AI_API_BRAND}
          accessibilityLabel="Key name"
          style={INPUT_STYLE}
        />
      </View>

      <View className="gap-2">
        <Text className="text-[13px] text-white/55">Monthly limit</Text>
        <AiApiLimitOptions
          options={limitOptions}
          value={limit}
          custom={isCustom}
          onSelect={value => {
            setDraft({ ...draft, isCustom: false, limit: value });
          }}
          onCustom={() => setDraft({ ...draft, isCustom: true })}
        />
        {isCustom ? (
          <SheetTextInput
            value={customText}
            onChangeText={text => setDraft({ ...draft, customText: text.replace(/[^0-9]/g, '') })}
            placeholder={`Amount in USD, up to ${maxLimitUsd}`}
            placeholderTextColor="rgba(255,255,255,0.35)"
            keyboardType="number-pad"
            maxLength={6}
            selectionColor={AI_API_BRAND}
            accessibilityLabel="Custom monthly limit in US dollars"
            style={INPUT_STYLE}
          />
        ) : null}
        <Text
          className={cn(
            'text-[13px] leading-[18px]',
            limitError ? 'text-[#FF6B6B]' : 'text-white/50',
          )}
        >
          {limitError ??
            'This key stops when it reaches the limit, so your agents can never spend more. Change it anytime.'}
        </Text>
      </View>

      {offersCard(billing, minimumUsd) ? (
        <View className="gap-2">
          <Text className="text-[13px] text-white/55">Pay with</Text>
          <AiApiPaymentMethods
            billing={billing}
            choice={choice}
            walletWarning={
              needsFunds
                ? `${formatAiApiUsd(walletBalanceUsd ?? 0)} available · Add ${amount} more`
                : undefined
            }
          />
          {choice.reason && !choice.needsCredits ? (
            <Text className="text-[13px] leading-[18px] text-[#FFC158]">{choice.reason}</Text>
          ) : null}
        </View>
      ) : (
        <View className="gap-2">
          <Text className="text-[13px] text-white/55">Paid from</Text>
          <View className="flex-row items-center gap-3 rounded-[14px] bg-[#262626] px-3.5 py-3">
            <View className="h-9 w-9 items-center justify-center rounded-full bg-[#333333]">
              <Wallet size={18} color="white" strokeWidth={AI_API_ICON_STROKE} />
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="text-[16px] font-semibold text-white">
                {billingAsset(billingTokens)}
              </Text>
              <Text
                className="text-[13px]"
                style={{ color: needsFunds ? '#FFC158' : 'rgba(255,255,255,0.6)' }}
              >
                {needsFunds
                  ? `${formatAiApiUsd(walletBalanceUsd ?? 0)} available · Add ${amount} more`
                  : walletBalanceUsd === null
                    ? 'Balance unavailable'
                    : `${formatAiApiUsd(walletBalanceUsd)} available`}
              </Text>
            </View>
          </View>
        </View>
      )}

      {choice.needsCredits ? (
        <AiApiCreditAmounts billing={billing} choice={choice} earnsCashback={cashbackRate > 0} />
      ) : null}
      {needsFunds ? (
        <Pressable accessibilityRole="button" onPress={onRefresh} className="self-start py-2">
          <Text className="font-medium text-brand">Refresh balance</Text>
        </Pressable>
      ) : null}
      {networkPricing ? (
        <Text className="text-[13px] leading-[18px] text-white/70">
          This key accepts current prices. If a model gets more expensive, we use another seller at
          or under that price, or stop requests to it if there isn’t one. Free requests never switch
          to paid.
        </Text>
      ) : null}
      {cashbackRate > 0 && !withCard ? (
        <View className="flex-row items-center gap-2.5 rounded-[14px] bg-brand/10 px-3.5 py-3">
          <Percent size={18} color={AI_API_BRAND} strokeWidth={AI_API_ICON_STROKE} />
          <Text className="flex-1 text-[14px] leading-[19px] text-brand">
            You get {formatAiApiRate(cashbackRate)} back on paid usage up to your monthly cap.
          </Text>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        onPress={submit}
        disabled={disabled}
        className={cn(
          'h-[52px] w-full flex-row items-center justify-center gap-2 rounded-full bg-brand active:opacity-80',
          disabled && 'opacity-50',
        )}
      >
        {isCreating || choice.isOpening ? <ActivityIndicator size="small" color="black" /> : null}
        <Text className="text-[16px] font-bold text-black">
          {choice.needsCredits
            ? buyCreditsLabel(choice.amountUsd)
            : needsBalance
              ? 'Check balance'
              : needsFunds
                ? `Add ${amount}`
                : 'Create key'}
        </Text>
      </Pressable>
    </View>
  );
};

/**
 * Create API key (Figma "3 · Create key"). When the Wallet has not allowed
 * charges yet — or the new limit needs a bigger daily allowance — creating asks
 * for one passkey signature first, then makes the key. Paid by card, it never
 * asks: credits are already Solid's to take.
 */

// Keep the draft while the deposit or swap UI takes over. A new create session
// remounts this component, so it never inherits another account’s draft.
const AiApiCreateKeySheet = ({
  isOpen,
  onOpenChange,
  suspended,
  initialDraft,
  ...props
}: AiApiCreateKeySheetProps) => {
  const { isDesktop } = useDimension();
  const [draft, setDraft] = useState<AiApiKeyDraft>(
    () =>
      initialDraft ?? {
        name: '',
        limit: props.limitOptions.includes(DEFAULT_LIMIT_USD)
          ? DEFAULT_LIMIT_USD
          : (props.limitOptions[0] ?? null),
        isCustom: false,
        customText: '',
      },
  );
  return (
    <CardBottomSheet
      isOpen={isOpen}
      isSuspended={suspended}
      onOpenChange={onOpenChange}
      contentKey="ai-api-create-key"
      fullBleed={
        isDesktop ? { title: 'Create API key', radius: 30, backgroundColor: '#1C1C1C' } : undefined
      }
      designTop={isDesktop ? 24 : 37}
      designBottom={34}
      scrollable
    >
      {body => <CreateKeyBody {...body} {...props} draft={draft} setDraft={setDraft} />}
    </CardBottomSheet>
  );
};

export default AiApiCreateKeySheet;
