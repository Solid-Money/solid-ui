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
const OUTLINE_COLOR = '#999999';
const ACTIVE_COLOR = '#FFFFFF';
const REWARDS_DETAIL_COLOR = '#111111';

const WALLET_PATH =
  'M20.3678 9.67473L13.278 3.64654C12.5297 3.01036 11.4303 3.01158 10.6835 3.64943L3.6288 9.67492C3.18392 10.0549 2.92772 10.6106 2.92772 11.1957V19.4575C2.92772 20.5621 3.82316 21.4575 4.92772 21.4575H8.96988V16.7959C8.96988 15.6913 9.86531 14.7959 10.9699 14.7959H13.0428C14.1473 14.7959 15.0428 15.6913 15.0428 16.7959V21.4575H19.0723C20.1768 21.4575 21.0723 20.5621 21.0723 19.4575V11.1984C21.0723 10.6118 20.8147 10.0547 20.3678 9.67473Z';

// Figma 32278:3833–3835. Each exported path keeps its own origin in the 24px icon.
const CARD_OUTLINE_PATH =
  'M4.25 0.75H16.75C18.683 0.75 20.25 2.317 20.25 4.25V12.75C20.25 14.683 18.683 16.25 16.75 16.25H4.25C2.317 16.25 0.75 14.683 0.75 12.75V4.25C0.75 2.317 2.317 0.75 4.25 0.75Z';

const SAVINGS_PATH =
  'M10.9323 0.750409H5.57485C5.40779 0.750409 5.32425 0.750409 5.25051 0.775848C5.18529 0.798337 5.12589 0.83505 5.07661 0.883323C5.02088 0.937907 4.98352 1.01262 4.9088 1.16205L0.999303 8.98103C0.820881 9.33791 0.73167 9.51635 0.753098 9.66137C0.771808 9.78796 0.841862 9.90134 0.946767 9.97469C1.06691 10.0587 1.26639 10.0587 1.66535 10.0587H7.44169L4.64921 19.3671L15.9989 7.59698C16.3819 7.19988 16.5733 7.00133 16.5845 6.83143C16.5942 6.68397 16.5333 6.54065 16.4204 6.44528C16.2904 6.33541 16.0146 6.33541 15.4629 6.33541H8.83794L10.9323 0.750409Z';

const EARN_BAR_PATHS = ['M4 13V20', 'M12 9V20', 'M20 2V20'] as const;

const REWARDS_OUTLINE_PATH =
  'M17.278 5.69833L9.25022 10.25M9.25022 10.25L1.22241 5.69833M9.25022 10.25V19.4068M5.00022 3.02092L13.5002 7.8403M17.7502 14.8966L9.98405 19.4726C9.7162 19.6246 9.58228 19.7004 9.44052 19.7302C9.31491 19.7566 9.18552 19.7566 9.06 19.7302C8.91815 19.7004 8.78423 19.6246 8.51638 19.4726L1.52746 15.5101C1.24459 15.3497 1.10314 15.2695 1.00014 15.1554C0.909033 15.0545 0.840079 14.9349 0.797891 14.8046C0.750215 14.6573 0.750215 14.4922 0.750215 14.1619V6.33805C0.750215 6.00779 0.750215 5.84266 0.797891 5.69538C0.840079 5.56508 0.909033 5.44548 1.00014 5.34458C1.10314 5.23051 1.24458 5.15032 1.52746 4.98993L8.51638 1.02733C8.78423 0.875465 8.91815 0.799531 9.06 0.769757C9.18552 0.743414 9.31491 0.743414 9.44052 0.769757C9.58228 0.799531 9.7162 0.875465 9.98405 1.02733L16.9729 4.98993C17.2559 5.15032 17.3973 5.23051 17.5003 5.34458C17.5914 5.44548 17.6604 5.56508 17.7025 5.69538C17.7502 5.84266 17.7502 6.00779 17.7502 6.33805V14.8966Z';

const REWARDS_DETAIL_PATH =
  'M17.278 5.69833L9.25022 10.25M9.25022 10.25L1.22241 5.69833M9.25022 10.25V19.4068M5.00022 3.02092L13.5002 7.8403';

const REWARDS_FILL_PATH =
  'M17.7502 14.8966L9.98405 19.4726C9.7162 19.6246 9.58228 19.7004 9.44052 19.7302C9.31491 19.7566 9.18552 19.7566 9.06 19.7302C8.91815 19.7004 8.78423 19.6246 8.51638 19.4726L1.52746 15.5101C1.24459 15.3497 1.10314 15.2695 1.00014 15.1554C0.909033 15.0545 0.840079 14.9349 0.797891 14.8046C0.750215 14.6573 0.750215 14.4922 0.750215 14.1619V6.33805C0.750215 6.00779 0.750215 5.84266 0.797891 5.69538C0.840079 5.56508 0.909033 5.44548 1.00014 5.34458C1.10314 5.23051 1.24458 5.15032 1.52746 4.98993L8.51638 1.02733C8.78423 0.875465 8.91815 0.799531 9.06 0.769757C9.18552 0.743414 9.31491 0.743414 9.44052 0.769757C9.58228 0.799531 9.7162 0.875465 9.98405 1.02733L16.9729 4.98993C17.2559 5.15032 17.3973 5.23051 17.5003 5.34458C17.5914 5.44548 17.6604 5.56508 17.7025 5.69538C17.7502 5.84266 17.7502 6.00779 17.7502 6.33805V14.8966Z';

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

type EasingKind = typeof LINEAR | typeof EASE_IN_OUT | typeof EASE_OUT;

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

  if (progress <= 0.15) return 1;
  if (progress >= 0.225) return 0;

  return 1 - easeOut((progress - 0.15) / 0.075);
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
 * Every icon drives its layers from one 2-second progress value so the scale,
 * stroke, and fill tracks stay coordinated with the exported timeline.
 */
export function AnimatedTabIcon({ name, focused, size = 24 }: AnimatedTabIconProps) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(focused && reduceMotion ? 1 : 0);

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
      duration: ANIMATION_DURATION_MS,
      easing: Easing.linear,
    });

    return () => cancelAnimation(progress);
  }, [focused, progress, reduceMotion]);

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
        <VectorFrame width={18.5004} height={20.5}>
          <Svg width="100%" height="100%" viewBox="0 0 18.5004 20.5" fill="none">
            <AnimatedPath
              animatedProps={outlineAnimatedProps}
              d={REWARDS_OUTLINE_PATH}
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
        <VectorFrame width={18.5004} height={20.5}>
          <Svg width="100%" height="100%" viewBox="0 0 18.5004 20.5" fill="none">
            <Path
              d={REWARDS_FILL_PATH}
              fill={ACTIVE_COLOR}
              stroke={ACTIVE_COLOR}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
          </Svg>
        </VectorFrame>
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
        {name === 'rewards' && (
          <Animated.View style={[styles.fillLayer, fillStyle]}>
            <VectorFrame width={18.5004} height={20.5}>
              <Svg width="100%" height="100%" viewBox="0 0 18.5004 20.5" fill="none">
                <Path
                  d={REWARDS_DETAIL_PATH}
                  fill="none"
                  stroke={REWARDS_DETAIL_COLOR}
                  strokeWidth={1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </VectorFrame>
          </Animated.View>
        )}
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
  },
  vectorFrame: {
    position: 'absolute',
  },
});
