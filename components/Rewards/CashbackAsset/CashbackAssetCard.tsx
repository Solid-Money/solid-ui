import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { Text } from '@/components/ui/text';
import { withAlpha } from '@/lib/cashbackAsset';

import CashbackAssetIcon from './CashbackAssetIcon';

import type { CashbackAssetOption } from '@/lib/types/cashback-asset';

export const cashbackAssetCardHeight = (width: number) => Math.round((width * 340) / 262);

/** A blocked card loses its colour: a neutral grey glass. */
export const UNAVAILABLE_TINT = '#5A5A5A';

/**
 * One asset in the picker (T-506, Eli's glass card): tinted glass in the
 * asset's colour, a share tag in the corner ("90%", "100% · no fee"), a check
 * on the card in view, the asset's mark in a glass circle, its name and line.
 * A blocked asset is grey, with "Not available" and its reason.
 */
export default function CashbackAssetCard({
  option,
  width,
  badge,
  line,
  position,
}: {
  option: CashbackAssetOption;
  width: number;
  badge: string;
  /** The payout token and supporting text beneath the asset name. */
  line: string;
  /** Offset from the carousel's center, in pages. */
  position: SharedValue<number>;
}) {
  const height = cashbackAssetCardHeight(width);
  const tint = option.available ? option.color : UNAVAILABLE_TINT;
  const iconSize = Math.round(width * 0.43);
  const focus = useDerivedValue(() => Math.max(0, 1 - Math.abs(position.value)));
  const corners = useAnimatedStyle(() => ({
    borderRadius: interpolate(focus.value, [0, 1], [38, 32]),
  }));
  const highlight = useAnimatedStyle(() => ({ opacity: focus.value }));
  const marker = useAnimatedStyle(() => {
    const size = interpolate(focus.value, [0, 1], [33, 28]);
    return {
      width: size,
      height: size,
      borderRadius: size / 2,
      borderColor: interpolateColor(focus.value, [0, 1], ['rgba(255,255,255,0.5)', '#FFFFFF']),
      backgroundColor: interpolateColor(focus.value, [0, 1], ['rgba(255,255,255,0)', '#FFFFFF']),
    };
  });

  return (
    <Animated.View style={[styles.shadow, { width, height }, corners]}>
      <Animated.View
        className="flex-1 items-center justify-between overflow-hidden px-[18px] pb-[22px] pt-[18px]"
        style={[styles.glass, Platform.OS === 'web' && styles.webGlassLayout, corners]}
      >
        <LinearGradient
          colors={[withAlpha(tint, 0.22), withAlpha(tint, 0.08), withAlpha(tint, 0.02)]}
          locations={[0, 0.6, 1]}
          style={StyleSheet.absoluteFill}
        />
        {/* The overlay raises the top tint from 22% to 30% at the carousel's center. */}
        <Animated.View style={[StyleSheet.absoluteFill, highlight]}>
          <LinearGradient
            colors={[withAlpha(tint, 0.103), withAlpha(tint, 0)]}
            locations={[0, 0.6]}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
        <Image
          source={require('@/assets/images/cashback-picker/sheen.png')}
          style={[styles.sheen, { left: width - 200 }]}
        />

        <View className="w-full flex-row items-center justify-between">
          <View className="shrink rounded-full border border-white/[0.14] bg-white/10 px-[11px] py-[5px]">
            <Text className="text-[13px] leading-[18px] text-white" style={styles.semibold}>
              {badge}
            </Text>
          </View>
          {option.available ? (
            <View style={styles.markerSlot}>
              <Animated.View style={[styles.marker, marker]}>
                <Animated.View style={highlight}>
                  <Image
                    source={require('@/assets/images/cashback-picker/check.svg')}
                    style={styles.check}
                  />
                </Animated.View>
              </Animated.View>
            </View>
          ) : null}
        </View>

        <CashbackAssetIcon asset={option.key} size={iconSize} dimmed={!option.available} picker />

        <View className="w-full items-center gap-0.5">
          <Text
            className={option.available ? 'text-white' : 'text-white/50'}
            style={[styles.semibold, styles.name]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {option.label}
          </Text>
          <Text
            className="text-center text-[13px] leading-[18px] text-white/80"
            style={styles.medium}
            numberOfLines={2}
          >
            {line}
          </Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shadow: { boxShadow: '0px 20px 40px -10px rgba(0, 0, 0, 0.45)' },
  glass: {
    backgroundColor: 'rgba(27, 27, 29, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    borderTopColor: 'rgba(255, 255, 255, 0.38)',
  },
  // Reanimated's web view drops the className layout utilities on this card.
  webGlassLayout: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 22,
  },
  sheen: { position: 'absolute', top: -181, width: 360, height: 360 },
  check: { width: 14, height: 14 },
  markerSlot: {
    width: 33,
    height: 30,
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexShrink: 0,
  },
  marker: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.75 },
  name: { fontSize: 32, lineHeight: 45 },
  medium: { fontFamily: 'MonaSans_500Medium', fontWeight: 'normal' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});
