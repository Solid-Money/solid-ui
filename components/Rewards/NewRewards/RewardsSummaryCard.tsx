import { Pressable, StyleSheet, View } from 'react-native';

import GreenStatsCard from '@/components/GreenStatsCard';
import { Text } from '@/components/ui/text';
import { formatBalance } from '@/lib/utils';

import CashbackDetailsSheet from './CashbackDetailsSheet';

import type { CashbackDetailsData } from './CashbackDetailsSheet.types';

const columnContainerClassName = 'min-w-0 flex-1 justify-center';
const columnClassName = 'min-h-24 items-center justify-center gap-2.5 px-2 active:opacity-70';
const labelClassName = 'font-normal text-[16px] leading-5 text-white/70';
const amountClassName = 'max-w-full text-center font-semibold text-[26px] leading-8 text-white';

interface RewardsSummaryCardProps {
  /** Everything earned from referrals so far. */
  referrals: number;
  /**
   * What the cashback sheet shows. The card's own figure is its lifetime
   * cashback, the same label as the sheet's "Lifetime cashback" row, so the
   * card and the sheet it opens can't disagree.
   */
  cashbackDetails: CashbackDetailsData;
  onGetMoreCashback: () => void;
  onReferralsPress: () => void;
}

const RewardsSummaryCard = ({
  referrals,
  cashbackDetails,
  onGetMoreCashback,
  onReferralsPress,
}: RewardsSummaryCardProps) => {
  // A lifetime figure, like the referrals total beside it.
  const cashbackAmount = cashbackDetails.allTimeCashbackLabel;
  const referralAmount = referrals > 0 ? formatBalance(referrals) : undefined;

  return (
    <GreenStatsCard className="mx-4">
      <View className="min-h-24 flex-row">
        <CashbackDetailsSheet
          triggerContainerClassName={columnContainerClassName}
          trigger={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Lifetime cashback. ${cashbackAmount}`}
              className={columnClassName}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                className={labelClassName}
                style={styles.regular}
              >
                Lifetime cashback
              </Text>
              <Text className={amountClassName} style={styles.semibold}>
                {cashbackAmount}
              </Text>
            </Pressable>
          }
          {...cashbackDetails}
          onGetMoreCashback={onGetMoreCashback}
        />
        <View className="w-px bg-white/10" />
        <View className={columnContainerClassName}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={referralAmount ? `Referrals. ${referralAmount}` : 'Invite a friend'}
            onPress={onReferralsPress}
            className={columnClassName}
          >
            <Text className={labelClassName} style={styles.regular}>
              Referrals
            </Text>
            {referralAmount ? (
              <Text className={amountClassName} style={styles.semibold}>
                {referralAmount}
              </Text>
            ) : (
              <View className="min-h-8 max-w-full items-center justify-center rounded-full bg-white/10 px-3.5">
                <Text
                  className="text-center text-[14px] font-semibold leading-5 text-white"
                  style={styles.semibold}
                >
                  Invite a friend
                </Text>
              </View>
            )}
          </Pressable>
        </View>
      </View>
    </GreenStatsCard>
  );
};

const styles = StyleSheet.create({
  regular: { fontFamily: 'MonaSans_400Regular' },
  // The loaded semibold face already has the intended weight.
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});

export default RewardsSummaryCard;
