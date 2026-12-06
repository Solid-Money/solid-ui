import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Check } from 'lucide-react-native';

import { Text } from '@/components/ui/text';
import { mixHex, withAlpha } from '@/lib/cashbackAsset';

import CashbackAssetIcon from './CashbackAssetIcon';

import type { CashbackAssetOption } from '@/lib/types/cashback-asset';

/** The card's height for a width (Eli: 262 × 340). */
export const cashbackAssetCardHeight = (width: number) => Math.round(width * 1.3);

/** A blocked card loses its colour: a neutral grey glass. */
const UNAVAILABLE_TINT = '#5A5A5A';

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
  selected,
}: {
  option: CashbackAssetOption;
  width: number;
  badge: string;
  /** Replaces the card's own line (the reason it can't be picked). */
  line?: string | null;
  selected: boolean;
}) {
  const height = cashbackAssetCardHeight(width);
  const tint = option.available ? option.color : UNAVAILABLE_TINT;
  const iconSize = Math.round(width * 0.43);
  const radius = Math.round(width * 0.1);

  return (
    <View
      style={[styles.card, { width, height, borderRadius: radius }]}
      className="items-center overflow-hidden border border-white/20"
    >
      <LinearGradient
        colors={[
          withAlpha(mixHex(tint, '#000000', 0.15), 0.85),
          withAlpha(mixHex(tint, '#0F0F10', 0.55), 0.9),
          withAlpha(mixHex(tint, '#0F0F10', 0.8), 0.95),
        ]}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      {/* The glass sheen along the top edge. */}
      <LinearGradient
        colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']}
        style={[StyleSheet.absoluteFill, { height: height * 0.35 }]}
      />

      <View className="w-full flex-row items-center justify-between px-4 pt-4">
        <View className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1">
          <Text className="text-[12px] font-medium leading-4 text-white" style={styles.medium}>
            {badge}
          </Text>
        </View>
        {option.available ? (
          selected ? (
            <View className="h-7 w-7 items-center justify-center rounded-full bg-white">
              <Check size={16} color="#000000" strokeWidth={3} />
            </View>
          ) : (
            <View className="h-7 w-7 rounded-full border-2 border-white/40" />
          )
        ) : null}
      </View>

      <View className="flex-1 items-center justify-center">
        <CashbackAssetIcon asset={option.key} size={iconSize} dimmed={!option.available} />
      </View>

      <View className="items-center gap-1 px-3 pb-6">
        <Text
          className={option.available ? 'font-semibold text-white' : 'font-semibold text-white/50'}
          style={[
            styles.semibold,
            { fontSize: Math.round(width * 0.12), lineHeight: Math.round(width * 0.14) },
          ]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {option.label}
        </Text>
        <Text
          className="text-center text-[13px] leading-[18px] text-white/70"
          style={styles.regular}
          numberOfLines={1}
        >
          {line ?? option.description}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#1A1A1A' },
  regular: { fontFamily: 'MonaSans_400Regular' },
  medium: { fontFamily: 'MonaSans_500Medium', fontWeight: 'normal' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});
