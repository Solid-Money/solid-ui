import { Pressable, TextStyle } from 'react-native';
import { Image } from 'expo-image';

import { BALANCE_VALUE_STYLE } from '@/components/BalanceHeadline';
import { TAB_SUMMARY_LABEL, TabSummaryHeadline } from '@/components/TabSummary';
import { Text } from '@/components/ui/text';
import { getTierDisplayName, getTierIcon } from '@/constants/rewards';
import { RewardsTier } from '@/lib/types';
import { compactNumberFormat } from '@/lib/utils';

const MAGNITUDE_STYLE: TextStyle = {
  ...BALANCE_VALUE_STYLE,
  color: 'rgba(255, 255, 255, 0.5)',
};
const SUFFIX_STYLE: TextStyle = {
  fontSize: 16,
  lineHeight: 23,
  fontWeight: '400',
  fontFamily: 'MonaSans_400Regular',
  color: 'rgba(255,255,255,0.7)',
};

interface PointsHeadlineProps {
  tier: RewardsTier;
  points: number;
  badge?: React.ReactNode;
  /**
   * Opens the membership sheet. The tier name is the affordance for it
   * everywhere it appears, so it is a press target here rather than a separate
   * "details" control the design does not have.
   */
  onPressTier?: () => void;
  onPressPoints?: () => void;
}

/** Current-tier badge + compact points count (e.g. "Prime" / "10.5M Points"). */
const PointsHeadline = ({
  tier,
  points,
  badge,
  onPressTier,
  onPressPoints,
}: PointsHeadlineProps) => {
  const formattedPoints = compactNumberFormat(points ?? 0);
  const numberParts = formattedPoints.match(/^([\d,]+(?:\.\d+)?)(.*)$/);
  const magnitude = numberParts?.[2];

  return (
    <TabSummaryHeadline
      label={
        <Pressable
          accessibilityRole={onPressTier ? 'button' : undefined}
          accessibilityLabel={onPressTier ? `${getTierDisplayName(tier)} membership` : undefined}
          onPress={onPressTier}
          disabled={!onPressTier}
          hitSlop={8}
          className="flex-row items-center gap-1.5 transition-opacity active:opacity-70"
        >
          <Image
            source={getTierIcon(tier)}
            style={{ width: 19, height: 19 }}
            contentFit="contain"
            tintColor="rgba(255,255,255,0.7)"
          />
          <Text className={TAB_SUMMARY_LABEL}>{getTierDisplayName(tier)}</Text>
        </Pressable>
      }
      value={
        <Pressable
          accessibilityRole={onPressPoints ? 'button' : undefined}
          accessibilityLabel={onPressPoints ? `${formattedPoints} points` : undefined}
          accessibilityHint={onPressPoints ? 'Opens your points details' : undefined}
          onPress={onPressPoints}
          disabled={!onPressPoints}
          hitSlop={5}
          className="flex-row items-baseline transition-opacity active:opacity-70"
        >
          <Text className="font-semibold" style={BALANCE_VALUE_STYLE}>
            {numberParts ? numberParts[1] : formattedPoints}
          </Text>
          {magnitude ? (
            <Text className="font-semibold" style={MAGNITUDE_STYLE}>
              {magnitude}
            </Text>
          ) : null}
          <Text style={[SUFFIX_STYLE, { marginLeft: 6 }]}>Points</Text>
        </Pressable>
      }
      badge={badge}
    />
  );
};

export default PointsHeadline;
