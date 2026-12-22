import { type ComponentProps, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Toast from 'react-native-toast-message';
import * as Haptics from 'expo-haptics';
import { Redirect, router } from 'expo-router';
import { Gift as GiftGlyph } from 'lucide-react-native';
import { isAddressEqual } from 'viem';

import { GiftCard, GiftThumbnail } from '@/components/Gifts/GiftCard';
import { senderBonusLine } from '@/components/Gifts/giftCopy';
import { GiftPicker } from '@/components/Gifts/GiftPicker';
import {
  FloatingGift,
  GiftGlow,
  GiftHeader,
  GiftScreen,
  Snowfall,
  useGiftFrame,
} from '@/components/Gifts/GiftScreen';
import { giftArt, SENDABLE_THEMES } from '@/components/Gifts/giftThemes';
import {
  GiftButton,
  GiftChip,
  GiftIcon,
  GiftIconButton,
  GiftTokenIcon,
} from '@/components/Gifts/GiftUi';
import Loading from '@/components/Loading';
import { BackButton } from '@/components/ui/back-button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import {
  type CreatedGift,
  GiftCancelledError,
  GiftUnconfirmedError,
  useCreateGift,
} from '@/hooks/useGiftActions';
import { useGiftConfig } from '@/hooks/useGifts';
import { useShareGift } from '@/hooks/useShareGift';
import { useWalletTokens } from '@/hooks/useWalletTokens';
import { track } from '@/lib/analytics';
import { cleanAmountInput, formatGiftUsd, formatGiftUsdShort } from '@/lib/gifts/format';
import { giftLinkLabel } from '@/lib/gifts/link';
import {
  giftAmountProblem,
  giftEarnsBonus,
  giftTokenAmount,
  giftUnits,
  giftWorthUsd,
} from '@/lib/gifts/rules';
import { cn } from '@/lib/utils';
import { userFacingErrorMessage } from '@/lib/utils/userFacingError';

import type { GiftConfig, GiftToken } from '@/lib/gifts/types';

const DISSOLVE_MS = 300;
const MESSAGE_MAX = 140;
const AMOUNTS = [10, 25, 50, 100];

type Draft = { themeIndex: number; amount: string; message: string; symbol: string };

const leave = () => (router.canGoBack() ? router.back() : router.replace(path.HOME));

/** One step of the flow, dissolving into the next. */
function Step({ children }: { children: ReactNode }) {
  return (
    <Animated.View
      entering={FadeIn.duration(DISSOLVE_MS)}
      exiting={FadeOut.duration(DISSOLVE_MS)}
      style={StyleSheet.absoluteFill}
    >
      {children}
    </Animated.View>
  );
}

/** Send a gift: choose it, check it, then share its link. */
export default function SendGiftScreen() {
  const { data: config, isPending } = useGiftConfig();
  const { baseTokens } = useWalletTokens();
  const { create, isPending: isCreating, totpModal } = useCreateGift();
  const [step, setStep] = useState<'compose' | 'review' | 'ready'>('compose');
  const [draft, setDraft] = useState<Draft>({
    themeIndex: 0,
    amount: '25',
    message: '',
    symbol: 'USDC',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** The gift once it is made, as it was made: later settings don't touch it. */
  const [sent, setSent] = useState<ComponentProps<typeof Ready> | null>(null);

  const balances = useMemo(
    () =>
      (config?.tokens ?? []).map(token => {
        const held = baseTokens.find(balance =>
          isAddressEqual(balance.contractAddress as `0x${string}`, token.address),
        );
        return { token, units: BigInt(held?.balance || '0') };
      }),
    [baseTokens, config?.tokens],
  );

  // Android's back button steps back through the flow, and never into a sent gift.
  useEffect(() => {
    if (step !== 'review') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isCreating) setStep('compose');
      return true;
    });
    return () => subscription.remove();
  }, [isCreating, step]);

  useEffect(() => {
    track(TRACKING_EVENTS.GIFT_SCREEN_VIEWED, { step });
  }, [step]);

  // Settings decide whether a gift can be started, not one being made or made
  // already. A refresh that failed leaves the last ones read in place.
  const token = config?.tokens.find(item => item.symbol === draft.symbol) ?? config?.tokens[0];
  if (!sent) {
    if (isPending) return <Loading />;
    if (!token || (!config?.enabled && !isSubmitting)) return <Redirect href={path.HOME} />;
  }

  const theme = SENDABLE_THEMES[draft.themeIndex];
  const usd = Number(draft.amount) || 0;
  const message = draft.message.trim();

  const submit = async () => {
    if (!config || !token) return;
    const bonusLine = giftEarnsBonus(usd, config.bonus)
      ? senderBonusLine(config.bonus, false)
      : null;
    setIsSubmitting(true);
    try {
      const created = await create({ token, usd, theme: theme.id, message });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined,
      );
      setSent({ gift: created, theme: theme.id, usd, symbol: token.symbol, message, bonusLine });
      setStep('ready');
    } catch (error) {
      if (error instanceof GiftCancelledError) return;
      if (error instanceof GiftUnconfirmedError) {
        Toast.show({
          type: 'info',
          text1: 'Still confirming your gift',
          text2: 'It will show up here in a moment, ready to share.',
        });
        router.replace(path.GIFTS);
        return;
      }
      Toast.show({
        type: 'error',
        text1: 'We couldn’t create your gift',
        text2: userFacingErrorMessage(error, 'Nothing was sent. Please try again.'),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View className="flex-1 bg-[#111111]">
      {step === 'compose' && config && token && (
        <Step key="compose">
          <Compose
            config={config}
            balances={balances}
            draft={{ ...draft, symbol: token.symbol }}
            onChange={patch => setDraft(now => ({ ...now, ...patch }))}
            onContinue={() => setStep('review')}
          />
        </Step>
      )}
      {step === 'review' && token && (
        <Step key="review">
          <Review
            theme={theme.id}
            usd={usd}
            token={token}
            message={message}
            isCreating={isCreating}
            onBack={() => setStep('compose')}
            onCreate={submit}
          />
        </Step>
      )}
      {step === 'ready' && sent && (
        <Step key="ready">
          <Ready {...sent} />
        </Step>
      )}
      {totpModal}
    </View>
  );
}

function Compose({
  config,
  balances,
  draft,
  onChange,
  onContinue,
}: {
  config: GiftConfig;
  balances: { token: GiftToken; units: bigint }[];
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  onContinue: () => void;
}) {
  const { headerTop, bottom } = useGiftFrame();
  const amountInput = useRef<TextInput>(null);
  const theme = SENDABLE_THEMES[draft.themeIndex];
  const usd = Number(draft.amount) || 0;
  const problem = giftAmountProblem(usd, config);
  const selected = balances.find(item => item.token.symbol === draft.symbol) ?? balances[0];
  const isShort = !problem && selected.units < giftUnits(usd, selected.token);
  const bonusLine = senderBonusLine(config.bonus, true);

  return (
    <GiftScreen
      background={
        <Animated.View
          key={theme.id}
          entering={FadeIn.duration(DISSOLVE_MS)}
          exiting={FadeOut.duration(DISSOLVE_MS)}
          style={StyleSheet.absoluteFill}
        >
          <GiftGlow source={theme.sendGlow} size={460} x={-20} y={40} breathe />
        </Animated.View>
      }
    >
      <GiftHeader
        title="Send a gift"
        style={{ marginTop: headerTop }}
        left={<BackButton variant="header" fallbackHref={path.HOME} />}
        right={
          <GiftIconButton label="Your gifts" onPress={() => router.push(path.GIFTS)}>
            <GiftGlyph size={20} color="#FFFFFF" />
          </GiftIconButton>
        }
      />
      <ScrollView
        className="flex-1"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24, paddingTop: 6 }}
      >
        <GiftPicker
          themes={SENDABLE_THEMES}
          selected={draft.themeIndex}
          onSelect={themeIndex => onChange({ themeIndex })}
        />

        <Pressable
          accessible={false}
          onPress={() => amountInput.current?.focus()}
          className="mt-[14px] flex-row items-center justify-center self-stretch"
        >
          <Text className="text-[60px] font-semibold leading-[72px] text-white">$</Text>
          <TextInput
            ref={amountInput}
            accessibilityLabel="Gift amount in dollars"
            value={draft.amount}
            onChangeText={text => onChange({ amount: cleanAmountInput(text) })}
            keyboardType="decimal-pad"
            inputMode="decimal"
            placeholder="0"
            placeholderTextColor="#FFFFFF40"
            maxLength={8}
            selectionColor="#94F27F"
            className="p-0 font-semibold text-white web:outline-none"
            style={[
              styles.amount,
              // A field as wide as what's in it, so "$25" stays centred.
              { width: amountWidth(draft.amount || '0') },
            ]}
          />
        </Pressable>
        <Text
          accessibilityLiveRegion="polite"
          className={cn(
            'mt-[2px] px-6 text-center text-[14px]',
            problem && draft.amount ? 'text-[#FFD151]' : 'text-white/60',
          )}
        >
          {(draft.amount && problem) ||
            `Up to ${formatGiftUsdShort(config.maxPacketUsd)} per gift · ${formatGiftUsdShort(
              config.remainingTodayUsd,
            )} left today`}
        </Text>

        <View className="mt-[17px] flex-row justify-center gap-2">
          {AMOUNTS.filter(
            amount => amount >= config.minPacketUsd && amount <= config.maxPacketUsd,
          ).map(amount => {
            const isSelected = usd === amount;
            return (
              <Pressable
                key={amount}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => onChange({ amount: String(amount) })}
                className={cn(
                  'h-10 items-center justify-center rounded-full px-5 active:opacity-80',
                  isSelected ? 'bg-white' : 'bg-white/10',
                )}
              >
                <Text
                  className={cn(
                    'text-[15px] font-semibold',
                    isSelected ? 'text-black' : 'text-white',
                  )}
                >
                  {formatGiftUsdShort(amount)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View className="mx-4 mt-7 h-[60px] flex-row items-center gap-3 rounded-[20px] bg-[#1C1C1C] px-4">
          <GiftIcon name="msg" />
          <TextInput
            accessibilityLabel="Message"
            value={draft.message}
            onChangeText={message => onChange({ message: message.replace(/\s*\n\s*/g, ' ') })}
            placeholder="Add a message"
            placeholderTextColor="#FFFFFF66"
            maxLength={MESSAGE_MAX}
            returnKeyType="done"
            selectionColor="#94F27F"
            className="h-full min-w-0 flex-1 p-0 text-[16px] font-medium text-white web:outline-none"
            style={styles.message}
          />
          <Text className="text-[13px] text-white/40">
            {`${draft.message.length}/${MESSAGE_MAX}`}
          </Text>
        </View>
        <Text className="ml-[34px] mt-2 text-[13px] text-white/50">
          Sign it, so they know who it’s from.
        </Text>

        <View accessibilityRole="radiogroup" className="mx-4 mt-4 flex-row gap-[10px]">
          {balances.map(({ token, units }) => {
            const isSelected = token.symbol === selected.token.symbol;
            const worth = giftWorthUsd(units, token);
            return (
              <Pressable
                key={token.symbol}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`Pay with ${token.symbol}, ${formatGiftUsd(worth)} available`}
                onPress={() => onChange({ symbol: token.symbol })}
                className="min-w-0 flex-1 flex-row items-center gap-3 rounded-[20px] bg-[#1C1C1C] p-[14px] active:opacity-80"
                style={[styles.payWith, isSelected && styles.payWithSelected]}
              >
                <GiftTokenIcon symbol={token.symbol} />
                <View className="min-w-0 flex-1">
                  <Text numberOfLines={1} className="text-[16px] font-semibold text-white">
                    {token.symbol}
                  </Text>
                  <Text numberOfLines={1} className="text-[13px] text-white/60">
                    {formatGiftUsd(worth)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {bonusLine && (
          <Text className="mx-[34px] mt-[26px] text-center text-[13px] leading-[18px] text-white/60">
            {`New friend? ${bonusLine.charAt(0).toUpperCase()}${bonusLine.slice(1)}`}
          </Text>
        )}
      </ScrollView>
      <View className="px-4 pt-2" style={{ paddingBottom: bottom }}>
        <GiftButton
          label={isShort ? `Not enough ${selected.token.symbol}` : 'Continue'}
          disabled={!!problem || isShort}
          onPress={onContinue}
        />
      </View>
    </GiftScreen>
  );
}

/** Room for `text` at the amount's size: Mona Sans figures are all but equal in width. */
const amountWidth = (text: string) =>
  [...text].reduce((width, char) => width + (char === '.' ? 17 : 37), 8);

function Row({
  label,
  children,
  isLast,
}: {
  label: string;
  children: ReactNode;
  isLast?: boolean;
}) {
  return (
    <View
      className={cn(
        'min-h-[52px] flex-row items-center justify-between gap-4 px-4 py-2',
        !isLast && 'border-b border-[#2A2A2A]',
      )}
    >
      <Text className="text-[15px] text-white/60">{label}</Text>
      {children}
    </View>
  );
}

function Review({
  theme,
  usd,
  token,
  message,
  isCreating,
  onBack,
  onCreate,
}: {
  theme: string;
  usd: number;
  token: GiftToken;
  message: string;
  isCreating: boolean;
  onBack: () => void;
  onCreate: () => void;
}) {
  const { headerTop, bottom, columnWidth } = useGiftFrame();
  const value = 'min-w-0 shrink text-right text-[15px] font-semibold text-white';
  return (
    <GiftScreen backgroundColor="#000000">
      <View
        className="flex-1 overflow-hidden rounded-t-[30px] bg-[#101010]"
        style={{ marginTop: headerTop + 4 - 16 }}
      >
        <GiftHeader
          title="Review gift"
          style={{ marginTop: 12 }}
          left={
            <View
              pointerEvents={isCreating ? 'none' : 'auto'}
              className={cn(isCreating && 'opacity-40')}
            >
              <BackButton variant="header" onPress={onBack} />
            </View>
          }
        />
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 }}
        >
          <GiftCard
            theme={theme}
            amount={formatGiftUsd(usd)}
            message={message}
            width={columnWidth - 32}
          />
          <View className="mt-4 overflow-hidden rounded-[20px] bg-[#1C1C1C]">
            <Row label="Pay with">
              <Text className={value}>{giftTokenAmount(giftUnits(usd, token), token)}</Text>
            </Row>
            {!!message && (
              <Row label="Message">
                <Text numberOfLines={2} className={value}>
                  {message}
                </Text>
              </Row>
            )}
            <Row label="Network">
              <Text className={value}>Base</Text>
            </Row>
            <Row label="Fee">
              <Text className={cn(value, 'text-[#94F27F]')}>Free</Text>
            </Row>
            <Row label="Not opened?" isLast>
              <Text className={value}>Take it back any time</Text>
            </Row>
          </View>
          <View className="mt-4 flex-row gap-3 rounded-[20px] bg-[#FFD15114] p-4">
            <View className="pt-[1px]">
              <GiftIcon name="link-warning" />
            </View>
            <Text className="min-w-0 flex-1 text-[14px] leading-5 text-[#FFD151]">
              The link is the gift. Whoever opens it first gets the money, so send it to one person,
              not a group.
            </Text>
          </View>
        </ScrollView>
        <View className="gap-[14px] px-4 pt-2" style={{ paddingBottom: bottom }}>
          <GiftButton
            label="Create gift link"
            icon="key"
            isLoading={isCreating}
            onPress={onCreate}
          />
          <Text className="text-center text-[13px] text-white/50">
            {`Confirm with your passkey. ${formatGiftUsd(usd)} leaves your wallet now.`}
          </Text>
        </View>
      </View>
    </GiftScreen>
  );
}

function Ready({
  gift,
  theme: themeId,
  usd,
  symbol,
  message,
  bonusLine,
}: {
  gift: CreatedGift;
  theme: string;
  usd: number;
  symbol: string;
  message: string;
  bonusLine: string | null;
}) {
  const { headerTop, bottom, scale } = useGiftFrame();
  const { share, copy, isCopied } = useShareGift();
  const theme = SENDABLE_THEMES.find(item => item.id === themeId) ?? SENDABLE_THEMES[0];
  return (
    <GiftScreen
      background={
        <>
          <GiftGlow source={giftArt('ready-glow.svg')} size={460} x={-20} y={60} breathe />
          <Snowfall scene="ready" />
        </>
      }
    >
      <GiftHeader
        style={{ marginTop: headerTop }}
        right={
          <GiftIconButton label="Close" onPress={leave}>
            <GiftIcon name="x" />
          </GiftIconButton>
        }
      />
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 24, paddingHorizontal: 16 }}
      >
        <View className="items-center" style={{ marginTop: -16 * scale }}>
          <FloatingGift source={theme.box} width={176 * scale} height={196 * scale} />
          <Text
            accessibilityRole="header"
            className="mt-5 text-center text-[32px] font-semibold leading-[38px] text-white"
          >
            Your gift is ready
          </Text>
          <Text className="mt-[10px] max-w-[310px] text-center text-[15px] leading-[21px] text-white/65">
            Send the link in a private chat. It opens in the Solid app or any browser.
          </Text>
        </View>
        <View className="mt-7 h-16 flex-row items-center gap-3 rounded-[20px] bg-[#1C1C1C] pl-4 pr-3">
          <GiftIcon name="link" />
          <Text numberOfLines={1} className="min-w-0 flex-1 text-[15px] font-medium text-white">
            {giftLinkLabel(gift.index)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isCopied ? 'Copied' : 'Copy gift link'}
            onPress={() => void copy(gift.link)}
            className="h-10 w-10 items-center justify-center rounded-full bg-[#2F2F2F] active:opacity-80"
          >
            {isCopied ? (
              <Animated.View key="copied" entering={FadeIn.duration(150)}>
                <Text className="text-[16px] font-bold text-[#94F27F]">✓</Text>
              </Animated.View>
            ) : (
              <GiftIcon name="copy" />
            )}
          </Pressable>
        </View>
        <View className="mt-3 flex-row items-center gap-[14px] rounded-[20px] bg-[#1C1C1C] py-[14px] pl-[14px] pr-4">
          <GiftThumbnail theme={theme.id} />
          <View className="min-w-0 flex-1 gap-[2px]">
            <Text numberOfLines={1} className="text-[16px] font-semibold text-white">
              {`${formatGiftUsd(usd)} ${symbol}`}
            </Text>
            {!!message && (
              <Text numberOfLines={1} className="text-[14px] text-white/60">
                {message}
              </Text>
            )}
          </View>
          <View className="self-center">
            <GiftChip label="Waiting" tone="yellow" />
          </View>
        </View>
        {bonusLine && (
          <Text className="mt-5 px-4 text-center text-[14px] leading-5 text-white/60">
            {`If your friend is new, ${bonusLine}`}
          </Text>
        )}
      </ScrollView>
      <View className="gap-3 px-4 pt-2" style={{ paddingBottom: bottom }}>
        <GiftButton label="Share gift link" icon="share" onPress={() => void share(gift.link)} />
        <GiftButton
          label="See your gifts"
          variant="secondary"
          onPress={() => router.replace(path.GIFTS)}
        />
      </View>
    </GiftScreen>
  );
}

const styles = StyleSheet.create({
  amount: {
    fontFamily: 'MonaSans_600SemiBold',
    fontSize: 60,
    height: 72,
    letterSpacing: -1.2,
  },
  message: { fontFamily: 'MonaSans_500Medium' },
  payWith: { borderColor: 'transparent', borderWidth: 1.5 },
  payWithSelected: { borderColor: '#FFFFFFE6' },
});
