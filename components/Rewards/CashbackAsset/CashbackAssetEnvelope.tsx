import { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Image } from 'expo-image';
import { ChevronUp } from 'lucide-react-native';

import { Text } from '@/components/ui/text';
import { cashbackAssetIcon } from '@/constants/cashbackAssetIcons';
import { envelopeColors, withAlpha } from '@/lib/cashbackAsset';

import type { CashbackAssetOption } from '@/lib/types/cashback-asset';

/** The envelope's height for a width: the coin's headroom plus the pocket. */
export const envelopeHeight = (width: number) => Math.round(width * 1.32);

interface CashbackAssetEnvelopeProps {
  option: CashbackAssetOption;
  width: number;
  /** The card in view: its coin rises out of the pocket. */
  active: boolean;
}

/**
 * One asset in the picker, drawn as an open envelope: a tinted back panel, the
 * asset's coin, and a pocket in front fading from the asset's colour to white,
 * its top edge dipping in a soft V. The coin of the card in view rises out of
 * the pocket on a spring; the others sink back in.
 */
export default function CashbackAssetEnvelope({
  option,
  width,
  active,
}: CashbackAssetEnvelopeProps) {
  const gradientId = useId().replace(/:/g, '');
  const reduceMotion = useReducedMotion();
  const colors = envelopeColors(option.color);
  const height = envelopeHeight(width);

  const coinSize = Math.round(width * 0.6);
  const radius = width * 0.15;
  // The pocket's corners meet the coin near its middle and its V dips past
  // the coin's lower edge, so the coin sits in the envelope, not on it.
  const backTop = coinSize * 0.3;
  const pocketTop = backTop + width * 0.07;
  const dip = pocketTop + width * 0.25;
  const sunk = coinSize * 0.2;

  const rise = useSharedValue(active ? 0 : sunk);
  const scale = useSharedValue(active ? 1 : 0.9);

  useEffect(() => {
    if (reduceMotion) {
      rise.value = active ? 0 : sunk;
      scale.value = active ? 1 : 0.9;
      return;
    }
    // The coin waits for the card to settle before it rises, so the pop reads
    // as the card's answer to landing rather than part of the swipe.
    rise.value = active
      ? withDelay(120, withSpring(0, { damping: 9, stiffness: 160, mass: 0.7 }))
      : withTiming(sunk, { duration: 220 });
    scale.value = active
      ? withDelay(120, withSpring(1, { damping: 10, stiffness: 180 }))
      : withTiming(0.9, { duration: 220 });
  }, [active, reduceMotion, rise, scale, sunk]);

  const coinStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: rise.value }, { scale: scale.value }],
  }));

  const icon = cashbackAssetIcon(option.key);
  const half = width / 2;
  const curve = (dip - pocketTop) * 0.5;
  // The pocket: rounded corners, a top edge that dips to a soft point.
  const pocket = [
    `M0 ${pocketTop + radius}`,
    `Q0 ${pocketTop} ${radius * 0.5} ${pocketTop + radius * 0.15}`,
    `Q${width * 0.25} ${pocketTop + curve} ${half} ${dip}`,
    `Q${width * 0.75} ${pocketTop + curve} ${width - radius * 0.5} ${pocketTop + radius * 0.15}`,
    `Q${width} ${pocketTop} ${width} ${pocketTop + radius}`,
    `L${width} ${height - radius}`,
    `Q${width} ${height} ${width - radius} ${height}`,
    `L${radius} ${height}`,
    `Q0 ${height} 0 ${height - radius}`,
    'Z',
  ].join(' ');
  const rim = [
    `M${radius * 0.5} ${pocketTop + radius * 0.15}`,
    `Q${width * 0.25} ${pocketTop + curve} ${half} ${dip}`,
    `Q${width * 0.75} ${pocketTop + curve} ${width - radius * 0.5} ${pocketTop + radius * 0.15}`,
  ].join(' ');

  return (
    <View style={{ width, height }} accessible={false}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${gradientId}-back`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.backTop} />
            <Stop offset="1" stopColor={colors.backBottom} />
          </LinearGradient>
        </Defs>
        <Rect
          x={width * 0.03}
          y={backTop}
          width={width * 0.94}
          height={height - backTop}
          rx={radius}
          fill={`url(#${gradientId}-back)`}
        />
      </Svg>

      <Animated.View
        style={[
          styles.coin,
          {
            width: coinSize,
            height: coinSize,
            borderRadius: coinSize / 2,
            left: (width - coinSize) / 2,
            shadowColor: option.color,
          },
          coinStyle,
        ]}
      >
        {icon ? (
          <Image
            source={icon}
            style={{ width: coinSize, height: coinSize }}
            contentFit="cover"
            accessible={false}
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: option.color }]} />
        )}
      </Animated.View>

      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`${gradientId}-pocket`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.pocketTop} stopOpacity={0.96} />
            <Stop offset="0.5" stopColor={colors.pocketMid} />
            <Stop offset="1" stopColor={colors.pocketBottom} />
          </LinearGradient>
        </Defs>
        <Path d={pocket} fill={`url(#${gradientId}-pocket)`} />
        <Path d={rim} stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={1.5} fill="none" />
      </Svg>

      <View style={[styles.copy, { top: dip + width * 0.04, paddingHorizontal: width * 0.08 }]}>
        <ChevronUp size={16} color={withAlpha(option.color, 0.55)} strokeWidth={2.5} />
        <Text
          style={[styles.label, { fontSize: Math.round(width * 0.105) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {option.label}
        </Text>
        {option.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {option.description}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  coin: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.85)',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  copy: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    color: '#111111',
    fontFamily: 'MonaSans_600SemiBold',
    fontWeight: 'normal',
    textAlign: 'center',
  },
  description: {
    color: '#5C5C5C',
    fontFamily: 'MonaSans_400Regular',
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
});
