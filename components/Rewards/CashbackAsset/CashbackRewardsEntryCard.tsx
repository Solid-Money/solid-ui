import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';

import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCashbackAssetRewards } from '@/hooks/useCashbackAsset';
import { track } from '@/lib/analytics';
import { cashbackRewardsEntrySubtitle } from '@/lib/cashbackAsset';

/**
 * The Rewards tab's "Rewards to claim" card (T-506, Eli's design): what is
 * ready and pending, and a Claim pill, both opening Your rewards. Shown only
 * to users the server gives cashback assets to (tagged team members while it
 * is staged); everyone else sees nothing.
 */
export default function CashbackRewardsEntryCard() {
  const { rewards } = useCashbackAssetRewards();
  if (!rewards) return null;

  const open = () => {
    track(TRACKING_EVENTS.CASHBACK_ASSET_ENTRY_PRESSED, {
      entry: 'rewards_card',
      current: rewards.current.asset,
      ready_usd: rewards.readyUsd,
      pending_usd: rewards.pendingUsd,
    });
    router.push(path.CASHBACK_REWARDS);
  };

  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${rewards.copy.entryTitle}. ${cashbackRewardsEntrySubtitle(rewards)}`}
      className="mx-4 mt-4 flex-row items-center gap-3 rounded-twice bg-card px-4 py-4 active:opacity-80"
    >
      <View className="min-w-0 flex-1 gap-0.5">
        <Text
          className="text-[16px] font-semibold leading-6 text-white"
          style={styles.semibold}
          numberOfLines={1}
        >
          {rewards.copy.entryTitle}
        </Text>
        <Text
          className="text-[13px] leading-[18px] text-white/60"
          style={styles.regular}
          numberOfLines={1}
        >
          {cashbackRewardsEntrySubtitle(rewards)}
        </Text>
      </View>
      {/* The whole card is the button; the pill is Eli's call to action. */}
      <View className="rounded-full bg-brand px-4 py-2">
        <Text className="text-[14px] font-semibold text-black" style={styles.semibold}>
          {rewards.copy.entryButton}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  regular: { fontFamily: 'MonaSans_400Regular' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});
