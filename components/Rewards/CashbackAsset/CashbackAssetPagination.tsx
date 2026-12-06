import { View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';

/** Eli's dots: 5px, the card in view's stretched into a pill. */
const DOT = 5;
const ACTIVE = 18;

function Segment({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - index);
    return {
      width: interpolate(distance, [0, 1], [ACTIVE, DOT], Extrapolation.CLAMP),
      opacity: interpolate(distance, [0, 1], [1, 0.3], Extrapolation.CLAMP),
    };
  });
  return (
    <Animated.View
      style={[{ height: DOT, borderRadius: DOT / 2, backgroundColor: '#FFFFFF' }, style]}
    />
  );
}

/**
 * The picker's dots: one per asset, the card in view's stretched and bright.
 * Follows the swipe as it happens, not only on settle.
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
      className="flex-row items-center justify-center gap-1.5"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: count }).map((_, index) => (
        <Segment key={index} index={index} progress={progress} />
      ))}
    </View>
  );
}
