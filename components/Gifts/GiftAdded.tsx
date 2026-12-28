import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { router } from 'expo-router';

import { GiftGlow, GiftScreen, useGiftFrame } from '@/components/Gifts/GiftScreen';
import { giftArt } from '@/components/Gifts/giftThemes';
import { GiftButton, GiftChip, GiftIcon } from '@/components/Gifts/GiftUi';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { useGiftConfig } from '@/hooks/useGifts';
import { daysLeft, formatGiftMoneyShort, formatGiftValue } from '@/lib/gifts/format';
import { cn } from '@/lib/utils';

import type { GiftClaimResult, PublicGift } from '@/lib/gifts/types';

/** From the content's top to the middle of the light behind the tick, as drawn. */
const LIGHT_CENTRE = 62;
const LIGHT_SIZE = 460;

/** The money's in; for someone new, the two steps to their bonus. */
export function GiftAdded({ gift, result }: { gift: PublicGift; result: GiftClaimResult | null }) {
  const { headerTop, bottom, isWide } = useGiftFrame();
  const contentTop = isWide ? 24 : headerTop + 40;
  const reduceMotion = useReducedMotion();
  const { data: config } = useGiftConfig();
  const amount = formatGiftValue(gift);
  // Only a bonus this very gift earned: an older one isn't what's being shown.
  const bonus = result?.bonus && !result.bonusRefusal ? result.bonus : null;
  const bonusLabel = bonus && formatGiftMoneyShort(bonus.bonusUsd);
  const left = bonus ? daysLeft(bonus.expiresAt) : 0;
  const isShared =
    config?.bonus.paidTo === 'both' && config.bonus.senderBonusUsd === bonus?.bonusUsd;

  const steps = [
    { title: 'Gift opened', body: `${amount} is in your wallet`, isDone: true },
    { title: 'Get your card', body: 'Next step', isDone: false },
    {
      title: 'Make your first purchase',
      body: isShared
        ? `You and your friend each get ${bonusLabel}`
        : `You get ${bonusLabel} in FUSE`,
      isDone: false,
    },
  ];

  return (
    <GiftScreen>
      {/* A phone's buttons stay by the thumb; a wide window has it all together in the middle. */}
      <View style={isWide ? styles.middle : styles.fill}>
        <View style={isWide ? styles.shrink : styles.fill}>
          <GiftGlow
            source={giftArt('added-glow.svg')}
            size={LIGHT_SIZE}
            x={-20}
            y={-60}
            // In the middle of a wide window it follows the tick, not the frame.
            top={isWide ? contentTop + LIGHT_CENTRE - LIGHT_SIZE / 2 : undefined}
            breathe
          />
          <ScrollView
            style={isWide ? styles.hug : styles.fill}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              alignItems: 'center',
              flexGrow: 1,
              paddingBottom: 24,
              paddingHorizontal: 16,
              paddingTop: contentTop,
            }}
          >
            <Animated.View
              entering={
                reduceMotion ? FadeIn.duration(300) : ZoomIn.springify().damping(12).stiffness(160)
              }
            >
              <View className="h-16 w-16 items-center justify-center rounded-full bg-[#94F27F26]">
                <GiftIcon name="check-green" />
              </View>
            </Animated.View>
            <Text accessibilityRole="header" className="mt-5 text-[16px] text-white/70">
              Added to your wallet
            </Text>
            <Text className="mt-1 text-[45px] font-semibold leading-[54px] text-white">
              {amount}
            </Text>
            <View className="mt-3 self-center">
              <GiftChip label={`${gift.symbol} · Christmas gift`} tone="neutral" />
            </View>

            {bonus && (
              <Animated.View
                entering={(reduceMotion ? FadeIn : FadeInDown).delay(150).duration(400)}
                style={styles.bonus}
              >
                <View className="flex-row items-center justify-between gap-2">
                  <Text className="shrink text-[18px] font-semibold text-white">
                    {`Get ${bonusLabel} in FUSE`}
                  </Text>
                  <GiftChip label={`${left} ${left === 1 ? 'day' : 'days'} left`} tone="yellow" />
                </View>
                <View className="mt-5">
                  {steps.map((step, index) => (
                    <Animated.View
                      key={step.title}
                      entering={(reduceMotion ? FadeIn : FadeInDown)
                        .delay(280 + index * 110)
                        .duration(350)}
                      style={styles.step}
                    >
                      <View className="items-center">
                        <View
                          className={cn(
                            'h-9 w-9 items-center justify-center rounded-full',
                            step.isDone ? 'bg-[#94F27F]' : 'bg-[#2F2F2F]',
                          )}
                        >
                          {step.isDone ? (
                            <GiftIcon name="check-black" />
                          ) : (
                            <Text className="text-[15px] font-semibold text-white">
                              {index + 1}
                            </Text>
                          )}
                        </View>
                        {index < steps.length - 1 && (
                          <View className="my-1 w-[2px] flex-1 rounded-full bg-white/10" />
                        )}
                      </View>
                      <View className={cn('min-w-0 flex-1', index < steps.length - 1 && 'pb-6')}>
                        <Text className="text-[16px] font-semibold text-white">{step.title}</Text>
                        <Text className="mt-[2px] text-[14px] text-white/60">{step.body}</Text>
                      </View>
                    </Animated.View>
                  ))}
                </View>
              </Animated.View>
            )}
          </ScrollView>
          <View className="gap-3 px-4 pt-2" style={{ paddingBottom: bottom }}>
            {bonus ? (
              <>
                <GiftButton label="Get your card" onPress={() => router.replace(path.CARD)} />
                <GiftButton
                  label="Go to wallet"
                  variant="secondary"
                  onPress={() => router.replace(path.HOME)}
                />
              </>
            ) : (
              <>
                <GiftButton label="Go to wallet" onPress={() => router.replace(path.HOME)} />
                {config?.enabled && (
                  <GiftButton
                    label="Send a gift of your own"
                    variant="secondary"
                    onPress={() => router.replace(path.GIFT_SEND)}
                  />
                )}
              </>
            )}
          </View>
        </View>
      </View>
    </GiftScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  middle: { flex: 1, justifyContent: 'center' },
  shrink: { flexShrink: 1 },
  /** As tall as what's in it, and scrolling when the window is shorter. */
  hug: { flexGrow: 0, flexShrink: 1 },
  // Animated views drop classes on web, so theirs are here.
  bonus: {
    alignSelf: 'stretch',
    backgroundColor: '#1C1C1C',
    borderRadius: 20,
    marginTop: 40,
    padding: 16,
  },
  step: { flexDirection: 'row', gap: 14 },
});
