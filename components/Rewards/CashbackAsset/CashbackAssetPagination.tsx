import { Pressable, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated';

const DOT = 6;
const ACTIVE = 20;

function Segment({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - index);
    return {
      width: interpolate(distance, [0, 1], [ACTIVE, DOT], Extrapolation.CLAMP),
      opacity: interpolate(distance, [0, 1], [1, 0.25], Extrapolation.CLAMP),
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
 * Follows the swipe as it happens, not only on settle. Each dot is also a
 * button that brings its asset into view, so the picker works without a
 * swipe: by keyboard on the web, and with a screen reader.
 */
export default function CashbackAssetPagination({
  labels,
  activeIndex,
  progress,
  onSelect,
}: {
  /** One per asset, in the carousel's order: what each dot's button says. */
  labels: string[];
  activeIndex: number;
  progress: SharedValue<number>;
  onSelect: (index: number) => void;
}) {
  return (
    <View className="flex-row items-center justify-center gap-1.5">
      {labels.map((label, index) => (
        <Pressable
          key={index}
          onPress={() => onSelect(index)}
          hitSlop={{ top: 12, bottom: 12, left: 3, right: 3 }}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ selected: index === activeIndex }}
        >
          <Segment index={index} progress={progress} />
        </Pressable>
      ))}
    </View>
  );
}
