import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { AssetLogo } from '@/components/Card/NewCardDetails/SpendMode/SpendModePanels';
import RenderTokenIcon from '@/components/RenderTokenIcon';
import getTokenIcon from '@/lib/getTokenIcon';

import type { CardAssetIdentity } from './cardAssetLists';
import type { ReactNode } from 'react';

const AnimatedAssetLogo = ({ children }: { children: ReactNode }) => {
  const phase = useSharedValue(1);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (!reduceMotion) {
      phase.value = 0;
      phase.value = withRepeat(withTiming(1, { duration: 2000, easing: Easing.linear }), -1);
    }
  }, [phase, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    const ease = Easing.bezierFn(0.22, 1, 0.36, 1);
    const progress = (end: number) => Math.min(1, Math.max(0, (phase.value - 0.18) / (end - 0.18)));
    return {
      opacity: ease(progress(0.255)),
      transform: [{ scale: ease(progress(0.39)) }],
    };
  });
  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
};

const CardAssetLogo = ({
  asset,
  animate = false,
}: {
  asset: CardAssetIdentity;
  animate?: boolean;
}) => {
  const logo = asset.icon ? (
    <AssetLogo icon={asset.icon} />
  ) : (
    <RenderTokenIcon
      tokenIcon={getTokenIcon({ tokenSymbol: asset.symbol, logoUrl: asset.logoUrl, size: 32 })}
      tokenName={asset.name}
      size={32}
    />
  );
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {animate ? <AnimatedAssetLogo>{logo}</AnimatedAssetLogo> : logo}
    </View>
  );
};

export default CardAssetLogo;
