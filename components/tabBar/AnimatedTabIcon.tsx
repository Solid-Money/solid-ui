import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolateColor,
  processColor,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Image } from 'expo-image';

export type AnimatedTabIconName =
  | 'wallet'
  | 'card'
  | 'savings'
  | 'earn'
  | 'rewards'
  | 'activity'
  | 'profile';

interface AnimatedTabIconProps {
  name: AnimatedTabIconName;
  focused: boolean;
  /** The navigation icon slot; the Figma glyph stays 24px inside it. */
  size?: number;
}

const ICON_SIZE = 24;
const ANIMATION_DURATION_MS = 2000;
const REWARDS_ANIMATION_DURATION_MS = 3200;
const OUTLINE_COLOR = '#999999';
const ACTIVE_COLOR = '#FFFFFF';

const WALLET_PATH =
  'M20.3678 9.67473L13.278 3.64654C12.5297 3.01036 11.4303 3.01158 10.6835 3.64943L3.6288 9.67492C3.18392 10.0549 2.92772 10.6106 2.92772 11.1957V19.4575C2.92772 20.5621 3.82316 21.4575 4.92772 21.4575H8.96988V16.7959C8.96988 15.6913 9.86531 14.7959 10.9699 14.7959H13.0428C14.1473 14.7959 15.0428 15.6913 15.0428 16.7959V21.4575H19.0723C20.1768 21.4575 21.0723 20.5621 21.0723 19.4575V11.1984C21.0723 10.6118 20.8147 10.0547 20.3678 9.67473Z';

// Figma 32278:3833–3835. Each exported path keeps its own origin in the 24px icon.
const CARD_OUTLINE_PATH =
  'M4.25 0.75H16.75C18.683 0.75 20.25 2.317 20.25 4.25V12.75C20.25 14.683 18.683 16.25 16.75 16.25H4.25C2.317 16.25 0.75 14.683 0.75 12.75V4.25C0.75 2.317 2.317 0.75 4.25 0.75Z';

const SAVINGS_PATH =
  'M10.9323 0.750409H5.57485C5.40779 0.750409 5.32425 0.750409 5.25051 0.775848C5.18529 0.798337 5.12589 0.83505 5.07661 0.883323C5.02088 0.937907 4.98352 1.01262 4.9088 1.16205L0.999303 8.98103C0.820881 9.33791 0.73167 9.51635 0.753098 9.66137C0.771808 9.78796 0.841862 9.90134 0.946767 9.97469C1.06691 10.0587 1.26639 10.0587 1.66535 10.0587H7.44169L4.64921 19.3671L15.9989 7.59698C16.3819 7.19988 16.5733 7.00133 16.5845 6.83143C16.5942 6.68397 16.5333 6.54065 16.4204 6.44528C16.2904 6.33541 16.0146 6.33541 15.4629 6.33541H8.83794L10.9323 0.750409Z';

const EARN_BAR_PATHS = ['M4 13V20', 'M12 9V20', 'M20 2V20'] as const;

const ACTIVITY_PATH =
  'M6.60589 19.0101C7.28358 19.6083 8.17371 19.9711 9.14871 19.9711C10.1236 19.9711 11.0138 19.6083 11.6915 19.0101M14.9151 6.51634C14.9151 4.98701 14.3075 3.52032 13.2261 2.43892C12.1447 1.35752 10.678 0.75 9.14871 0.75C7.61938 0.75 6.15266 1.35752 5.07126 2.43892C3.98987 3.52032 3.38233 4.98701 3.38233 6.51634C3.38233 9.4862 2.63316 11.5196 1.79627 12.8645C1.09034 13.999 0.73737 14.5663 0.750315 14.7245C0.764645 14.8997 0.801761 14.9665 0.942959 15.0713C1.07047 15.1659 1.64532 15.1659 2.79499 15.1659H15.5024C16.6521 15.1659 17.2269 15.1659 17.3544 15.0713C17.4956 14.9665 17.5327 14.8997 17.547 14.7245C17.56 14.5663 17.207 13.999 16.5011 12.8645C15.6642 11.5196 14.9151 9.4862 14.9151 6.51634Z';

const PROFILE_HEAD_PATH =
  'M8.75052 8.74996C10.9597 8.74996 12.7505 6.95911 12.7505 4.74998C12.7505 2.54085 10.9597 0.75 8.75052 0.75C6.5414 0.75 4.75055 2.54085 4.75055 4.74998C4.75055 6.95911 6.5414 8.74996 8.75052 8.74996Z';

const PROFILE_BODY_PATH =
  'M16.75 16.25C16.75 18.7353 16.75 20.75 8.75009 20.75C0.750134 20.75 0.750134 18.7353 0.750134 16.25C0.750134 13.7647 4.33183 11.75 8.75009 11.75C13.1684 11.75 16.75 13.7647 16.75 16.25Z';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// The web SVG renderer accepts a brush object. Native Reanimated processes the color itself.
const webCardStrokeAdapter = (props: Record<string, unknown>) => {
  'worklet';

  if (typeof props.stroke === 'string') {
    props.stroke = { type: 0, payload: processColor(props.stroke) };
  }
};

const LINEAR = 0;
const EASE_IN_OUT = 1;
const EASE_OUT = 2;
const REWARDS_SPRING = 3;

type EasingKind = typeof LINEAR | typeof EASE_IN_OUT | typeof EASE_OUT | typeof REWARDS_SPRING;

const easeInOut = Easing.bezier(0.42, 0, 0.58, 1).factory();
const easeOut = Easing.bezier(0, 0, 0.58, 1).factory();

const WALLET_SCALE_TIMES = [0, 0.045, 0.09825, 0.1575, 0.25015, 1] as const;
const WALLET_SCALE_VALUES = [1, 0.926, 1.035, 0.992, 0.998, 0.998] as const;
const WALLET_SCALE_EASINGS = [EASE_IN_OUT, EASE_IN_OUT, EASE_IN_OUT, EASE_OUT, LINEAR] as const;

const SAVINGS_SCALE_TIMES = [0, 0.0281, 0.0686, 0.1275, 0.195, 0.25015, 1] as const;
const SAVINGS_SCALE_VALUES = [1, 0.935, 1.071, 0.993, 1.002, 0.999, 0.999] as const;
const SAVINGS_SCALE_EASINGS = [
  EASE_IN_OUT,
  EASE_IN_OUT,
  EASE_IN_OUT,
  EASE_IN_OUT,
  EASE_OUT,
  LINEAR,
] as const;

const SAVINGS_ROTATE_TIMES = [0, 0.01615, 0.0566, 0.0765, 1] as const;
const SAVINGS_ROTATE_VALUES = [0, 0, 5, 0, 0] as const;
const SAVINGS_ROTATE_EASINGS = [LINEAR, EASE_OUT, EASE_OUT, LINEAR] as const;

const CARD_SCALE_TIMES = [0, 0.0281, 0.0686, 0.1275, 0.195, 0.2502, 1] as const;
const CARD_ROTATE_TIMES = [0, 0.0162, 0.0566, 0.0765, 1] as const;

// Figma 32640:2067. Both layers share the turn and scale, with staggered fades.
const REWARDS_SCALE_TIMES = [0, 0.0625, 0.1, 0.20625, 0.28125, 1] as const;
const REWARDS_SCALE_VALUES = [1, 1, 0.84, 1.14, 1, 1] as const;
const REWARDS_SCALE_EASINGS = [LINEAR, EASE_OUT, REWARDS_SPRING, EASE_OUT, LINEAR] as const;
const REWARDS_ROTATE_TIMES = [0, 0.0625, 0.25, 1] as const;
const REWARDS_ROTATE_VALUES = [0, 0, 90, 90] as const;
const REWARDS_ROTATE_EASINGS = [LINEAR, EASE_IN_OUT, LINEAR] as const;
const REWARDS_OUTLINE_FADE_TIMES = [0, 0.0625, 0.15625, 1] as const;
const REWARDS_OUTLINE_FADE_VALUES = [1, 1, 0, 0] as const;
const REWARDS_FILL_FADE_TIMES = [0, 0.08125, 0.175, 1] as const;
const REWARDS_FILL_FADE_VALUES = [0, 0, 1, 1] as const;
const REWARDS_FADE_EASINGS = [LINEAR, EASE_OUT, LINEAR] as const;

const EARN_BAR_TRANSLATE_TIMES = [
  [0, 0.05, 0.12, 0.23, 1],
  [0, 0.075, 0.145, 0.25, 1],
  [0, 0.1, 0.17, 0.27, 1],
] as const;

const EARN_BAR_TRANSLATE_VALUES = [
  [0, -1.5, 0.4, 0, 0],
  [0, -2, 0.5, 0, 0],
  [0, -1.25, 0.35, 0, 0],
] as const;

const EARN_BAR_TRANSLATE_EASINGS = [EASE_OUT, EASE_IN_OUT, EASE_OUT, LINEAR] as const;

const ACTIVITY_ROTATE_TIMES = [0, 0.01615, 0.0566, 0.0915, 0.1275, 1] as const;
const ACTIVITY_ROTATE_VALUES = [0, 0, 7, -3.5, 0, 0] as const;
const ACTIVITY_ROTATE_EASINGS = [LINEAR, EASE_OUT, EASE_IN_OUT, EASE_OUT, LINEAR] as const;

const applyEasing = (progress: number, easing: EasingKind) => {
  'worklet';

  if (easing === EASE_IN_OUT) return easeInOut(progress);
  if (easing === EASE_OUT) return easeOut(progress);
  if (easing === REWARDS_SPRING) {
    const phase = progress * 7.7443;
    return 1 - Math.exp(-progress * 7.591) * (Math.cos(phase) + 0.9802 * Math.sin(phase));
  }
  return progress;
};

const interpolateKeyframes = (
  progress: number,
  times: readonly number[],
  values: readonly number[],
  easings: readonly EasingKind[],
) => {
  'worklet';

  if (progress <= times[0]) return values[0];

  for (let index = 0; index < times.length - 1; index += 1) {
    const start = times[index];
    const end = times[index + 1];

    if (progress <= end) {
      const segmentProgress = Math.min(Math.max((progress - start) / (end - start), 0), 1);
      const easedProgress = applyEasing(segmentProgress, easings[index] ?? LINEAR);

      return values[index] + (values[index + 1] - values[index]) * easedProgress;
    }
  }

  return values[values.length - 1];
};

const getScale = (progress: number, name: AnimatedTabIconName) => {
  'worklet';

  if (name === 'rewards') {
    return interpolateKeyframes(
      progress,
      REWARDS_SCALE_TIMES,
      REWARDS_SCALE_VALUES,
      REWARDS_SCALE_EASINGS,
    );
  }

  if (name === 'card' || name === 'savings' || name === 'earn') {
    return interpolateKeyframes(
      progress,
      name === 'card' ? CARD_SCALE_TIMES : SAVINGS_SCALE_TIMES,
      SAVINGS_SCALE_VALUES,
      SAVINGS_SCALE_EASINGS,
    );
  }

  return interpolateKeyframes(
    progress,
    WALLET_SCALE_TIMES,
    WALLET_SCALE_VALUES,
    WALLET_SCALE_EASINGS,
  );
};

const getRotation = (progress: number, name: AnimatedTabIconName) => {
  'worklet';

  if (name === 'rewards') {
    return interpolateKeyframes(
      progress,
      REWARDS_ROTATE_TIMES,
      REWARDS_ROTATE_VALUES,
      REWARDS_ROTATE_EASINGS,
    );
  }

  if (name === 'activity') {
    return interpolateKeyframes(
      progress,
      ACTIVITY_ROTATE_TIMES,
      ACTIVITY_ROTATE_VALUES,
      ACTIVITY_ROTATE_EASINGS,
    );
  }

  if (name !== 'card' && name !== 'savings' && name !== 'earn') return 0;

  return interpolateKeyframes(
    progress,
    name === 'card' ? CARD_ROTATE_TIMES : SAVINGS_ROTATE_TIMES,
    SAVINGS_ROTATE_VALUES,
    SAVINGS_ROTATE_EASINGS,
  );
};

const getFillOpacity = (progress: number, name: AnimatedTabIconName) => {
  'worklet';

  if (name === 'rewards') {
    return interpolateKeyframes(
      progress,
      REWARDS_FILL_FADE_TIMES,
      REWARDS_FILL_FADE_VALUES,
      REWARDS_FADE_EASINGS,
    );
  }

  const usesSavingsFade = name === 'savings' || name === 'earn';
  const fadeStart = name === 'card' ? 0.1564 : usesSavingsFade ? 0.15635 : 0.1376;
  const fadeEnd = name === 'card' ? 0.2502 : usesSavingsFade ? 0.25015 : 0.2374;

  if (progress <= fadeStart) return 0;
  if (progress >= fadeEnd) return 1;

  return easeOut((progress - fadeStart) / (fadeEnd - fadeStart));
};

const getOutlineColorProgress = (progress: number) => {
  'worklet';

  if (progress <= 0.075) return 0;
  if (progress >= 0.15) return 1;

  return easeOut((progress - 0.075) / 0.075);
};

const getRewardsOutlineOpacity = (progress: number) => {
  'worklet';

  return interpolateKeyframes(
    progress,
    REWARDS_OUTLINE_FADE_TIMES,
    REWARDS_OUTLINE_FADE_VALUES,
    REWARDS_FADE_EASINGS,
  );
};

type VectorFrameProps = {
  width: number;
  height: number;
  children: React.ReactNode;
};

function VectorFrame({ width, height, children }: VectorFrameProps) {
  return (
    <View
      style={[
        styles.vectorFrame,
        {
          left: (ICON_SIZE - width) / 2,
          top: (ICON_SIZE - height) / 2,
          width,
          height,
        },
      ]}
    >
      {children}
    </View>
  );
}

type EarnBarProps = {
  index: 0 | 1 | 2;
  progress: SharedValue<number>;
  variant: 'outline' | 'fill';
};

function EarnBar({ index, progress, variant }: EarnBarProps) {
  const motionStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolateKeyframes(
          progress.value,
          EARN_BAR_TRANSLATE_TIMES[index],
          EARN_BAR_TRANSLATE_VALUES[index],
          EARN_BAR_TRANSLATE_EASINGS,
        ),
      },
    ],
  }));

  const animatedProps = useAnimatedProps(() => ({
    stroke:
      variant === 'outline'
        ? (interpolateColor(
            getOutlineColorProgress(progress.value),
            [0, 1],
            [OUTLINE_COLOR, ACTIVE_COLOR],
          ) as string)
        : ACTIVE_COLOR,
  }));

  return (
    <Animated.View style={[styles.fillLayer, motionStyle]}>
      <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
        <AnimatedPath
          animatedProps={animatedProps}
          d={EARN_BAR_PATHS[index]}
          fill="none"
          stroke={variant === 'outline' ? OUTLINE_COLOR : ACTIVE_COLOR}
          strokeWidth={variant === 'outline' ? 1.5 : 3}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
}

function EarnBars({ progress, variant }: Omit<EarnBarProps, 'index'>) {
  return (
    <>
      <EarnBar index={0} progress={progress} variant={variant} />
      <EarnBar index={1} progress={progress} variant={variant} />
      <EarnBar index={2} progress={progress} variant={variant} />
    </>
  );
}

/**
 * Navigation icons from the Figma motion set.
 * Each icon drives its layers from one progress value so the tracks stay coordinated.
 */
export function AnimatedTabIcon({ name, focused, size = 24 }: AnimatedTabIconProps) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(focused && reduceMotion ? 1 : 0);
  const duration = name === 'rewards' ? REWARDS_ANIMATION_DURATION_MS : ANIMATION_DURATION_MS;

  useEffect(() => {
    cancelAnimation(progress);

    if (!focused) {
      progress.value = 0;
      return;
    }

    if (reduceMotion) {
      progress.value = 1;
      return;
    }

    progress.value = 0;
    progress.value = withTiming(1, {
      duration,
      easing: Easing.linear,
    });

    return () => cancelAnimation(progress);
  }, [duration, focused, progress, reduceMotion]);

  const motionStyle = useAnimatedStyle(() => {
    const scale = getScale(progress.value, name);
    const rotation = getRotation(progress.value, name);

    return {
      transform: [{ rotate: `${rotation}deg` }, { scaleX: scale }, { scaleY: scale }],
    };
  });

  const fillStyle = useAnimatedStyle(() => ({
    opacity: getFillOpacity(progress.value, name),
  }));

  const outlineStyle = useAnimatedStyle(() => {
    if (name === 'card') return { opacity: 1 - getFillOpacity(progress.value, name) };
    return { opacity: name === 'rewards' ? getRewardsOutlineOpacity(progress.value) : 1 };
  });

  const outlineAnimatedProps = useAnimatedProps(
    () => ({
      stroke: interpolateColor(
        getOutlineColorProgress(progress.value),
        [0, 1],
        [OUTLINE_COLOR, ACTIVE_COLOR],
      ) as string,
    }),
    undefined,
    Platform.OS === 'web' && name === 'card' ? webCardStrokeAdapter : undefined,
  );

  const renderOutline = () => {
    if (name === 'card') {
      const stroke = {
        animatedProps: outlineAnimatedProps,
        stroke: OUTLINE_COLOR,
        strokeWidth: 1.5,
      };
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <AnimatedPath {...stroke} d={CARD_OUTLINE_PATH} transform="translate(1.5 3.5)" />
          <AnimatedPath {...stroke} d="M0 0.75H19.5" transform="translate(2.25 8.5)" />
          <AnimatedPath
            {...stroke}
            d="M0.75 0.75H4.25"
            strokeLinecap="round"
            transform="translate(5.25 14.25)"
          />
        </Svg>
      );
    }

    if (name === 'wallet') {
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <AnimatedPath
            animatedProps={outlineAnimatedProps}
            d={WALLET_PATH}
            fill="none"
            stroke={OUTLINE_COLOR}
            strokeWidth={1.5}
          />
        </Svg>
      );
    }

    if (name === 'savings') {
      return (
        <VectorFrame width={17.3355} height={20.1171}>
          <Svg width="100%" height="100%" viewBox="0 0 17.3355 20.1171" fill="none">
            <AnimatedPath
              animatedProps={outlineAnimatedProps}
              d={SAVINGS_PATH}
              fill="none"
              stroke={OUTLINE_COLOR}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </VectorFrame>
      );
    }

    if (name === 'earn') {
      return <EarnBars progress={progress} variant="outline" />;
    }

    if (name === 'rewards') {
      return (
        <Image
          accessible={false}
          source={require('@/assets/tabs-icons/rewards-star-outline.svg')}
          style={styles.rewardsOutline}
        />
      );
    }

    if (name === 'activity') {
      return (
        <VectorFrame width={18.2973} height={20.7211}>
          <Svg width="100%" height="100%" viewBox="0 0 18.2973 20.7211" fill="none">
            <AnimatedPath
              animatedProps={outlineAnimatedProps}
              d={ACTIVITY_PATH}
              fill="none"
              stroke={OUTLINE_COLOR}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </VectorFrame>
      );
    }

    return (
      <VectorFrame width={17.5002} height={21.5}>
        <Svg width="100%" height="100%" viewBox="0 0 17.5002 21.5" fill="none">
          <AnimatedPath
            animatedProps={outlineAnimatedProps}
            d={PROFILE_HEAD_PATH}
            fill="none"
            stroke={OUTLINE_COLOR}
            strokeWidth={1.5}
          />
          <AnimatedPath
            animatedProps={outlineAnimatedProps}
            d={PROFILE_BODY_PATH}
            fill="none"
            stroke={OUTLINE_COLOR}
            strokeWidth={1.5}
          />
        </Svg>
      </VectorFrame>
    );
  };

  const renderFill = () => {
    if (name === 'card') {
      return (
        <Image
          accessible={false}
          source={require('@/assets/images/card-tab/card.svg')}
          style={styles.icon}
        />
      );
    }

    if (name === 'wallet') {
      return (
        <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
          <Path d={WALLET_PATH} fill={ACTIVE_COLOR} stroke={ACTIVE_COLOR} strokeWidth={1.5} />
        </Svg>
      );
    }

    if (name === 'savings') {
      return (
        <VectorFrame width={17.3355} height={20.1171}>
          <Svg width="100%" height="100%" viewBox="0 0 17.3355 20.1171" fill="none">
            <Path
              d={SAVINGS_PATH}
              fill={ACTIVE_COLOR}
              stroke={ACTIVE_COLOR}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </VectorFrame>
      );
    }

    if (name === 'earn') {
      return <EarnBars progress={progress} variant="fill" />;
    }

    if (name === 'rewards') {
      return (
        <Image
          accessible={false}
          source={require('@/assets/tabs-icons/rewards-star-filled.svg')}
          style={styles.rewardsFill}
        />
      );
    }

    if (name === 'activity') {
      return (
        <VectorFrame width={18.2973} height={20.7211}>
          <Svg width="100%" height="100%" viewBox="0 0 18.2973 20.7211" fill="none">
            <Path
              d={ACTIVITY_PATH}
              fill={ACTIVE_COLOR}
              stroke={ACTIVE_COLOR}
              strokeWidth={1.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </VectorFrame>
      );
    }

    return (
      <VectorFrame width={17.5002} height={21.5}>
        <Svg width="100%" height="100%" viewBox="0 0 17.5002 21.5" fill="none">
          <Path d={PROFILE_HEAD_PATH} fill={ACTIVE_COLOR} stroke={ACTIVE_COLOR} strokeWidth={1.5} />
          <Path d={PROFILE_BODY_PATH} fill={ACTIVE_COLOR} stroke={ACTIVE_COLOR} strokeWidth={1.5} />
        </Svg>
      </VectorFrame>
    );
  };

  return (
    <View style={[styles.slot, { width: size, height: size }]}>
      <Animated.View style={[styles.icon, motionStyle]}>
        <Animated.View style={[styles.fillLayer, outlineStyle]}>{renderOutline()}</Animated.View>
        <Animated.View style={[styles.fillLayer, fillStyle]}>{renderFill()}</Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    position: 'relative',
    width: ICON_SIZE,
    height: ICON_SIZE,
  },
  fillLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardsOutline: { width: 21.3615, height: 21.3615 },
  // The SVG has a 32px canvas and Figma displays it in a centered 31px layer.
  rewardsFill: { width: 31, height: 31 },
  vectorFrame: {
    position: 'absolute',
  },
});
