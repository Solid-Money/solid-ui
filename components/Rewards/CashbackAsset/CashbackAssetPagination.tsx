import { View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';

const DOT = 6;
const ACTIVE = 16;

function Segment({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - index);
    return {
      width: interpolate(distance, [0, 1], [ACTIVE, DOT], Extrapolation.CLAMP),
      opacity: interpolate(distance, [0, 1], [1, 0.25], Extrapolation.CLAMP),
    };
  });
  return (
    <Animated.View style={[{ height: 3, borderRadius: 1.5, backgroundColor: '#FFFFFF' }, style]} />
  );
}

/**
 * The picker's segmented line: one short dash per asset, the card in view's
 * stretched and bright. Follows the swipe as it happens, not only on settle.
 */
export default function CashbackAssetPagination({
  count,
  progress,
}: {
  count: number;
  progress: SharedValue<number>;
}) {
  return (
    <View
      className="flex-row items-center justify-center gap-1"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: count }).map((_, index) => (
        <Segment key={index} index={index} progress={progress} />
      ))}
    </View>
  );
}
