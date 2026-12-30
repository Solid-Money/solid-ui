import { useState } from 'react';
import { StyleSheet, Text as NativeText, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { Text } from '@/components/ui/text';

import type { CashbackBandsSummary } from '@/lib/cashbackBands';

const spendMarker = require('@/assets/images/cashback-sheet/spend-marker.svg');

const TRACK_GAP = 4;
const MARKER_SIZE = 20;
const FILL_COLORS = ['#54B85C', '#94F27F'] as const;
const REST_COLORS = ['rgba(148,242,127,0.30)', 'rgba(148,242,127,0)'] as const;
const START = { x: 0, y: 0.5 };
const END = { x: 1, y: 0.5 };

const CashbackBandsProgress = ({ bands }: { bands: CashbackBandsSummary }) => {
  const [width, setWidth] = useState(0);
  const inside = bands.state === 'inside';
  const availableWidth = Math.max(0, width - TRACK_GAP);
  const firstWidth = availableWidth * (5 / 9);
  const restWidth = availableWidth - firstWidth;
  const firstFill = firstWidth * bands.progress.firstBand;
  const restFill = restWidth * bands.progress.rest;
  const markerCenter = inside ? firstFill : firstWidth + TRACK_GAP + restFill;
  const markerLeft = Math.max(0, Math.min(markerCenter - MARKER_SIZE / 2, width - MARKER_SIZE));

  return (
    <View className="w-full gap-4 rounded-twice bg-[#2B2B2B] p-5">
      <View className="flex-row flex-wrap items-center justify-between gap-x-2">
        <Text className="font-normal text-white/50" style={styles.caption}>
          Spent this month
        </Text>
        {bands.resetsLabel && (
          <Text className="font-normal text-white/50" style={styles.caption}>
            {`Resets ${bands.resetsLabel}`}
          </Text>
        )}
      </View>

      <View
        className="relative h-5 flex-row items-center"
        style={styles.trackGap}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <View className="h-3 overflow-hidden rounded-full" style={styles.firstTrack}>
          <LinearGradient
            colors={FILL_COLORS}
            start={START}
            end={END}
            style={[styles.fill, { width: firstFill }]}
          />
        </View>
        <LinearGradient colors={REST_COLORS} start={START} end={END} style={styles.restTrack}>
          <LinearGradient
            colors={FILL_COLORS}
            start={START}
            end={END}
            style={[styles.fill, { width: restFill }]}
          />
        </LinearGradient>
        {width > 0 && (
          <Image
            accessible={false}
            source={spendMarker}
            style={[styles.marker, { left: markerLeft }]}
          />
        )}
      </View>

      <View className="flex-row" style={styles.trackGap}>
        <View className="min-w-0 flex-[5] gap-0.5">
          <Text
            className={inside ? 'font-medium text-white' : 'font-medium text-white/50'}
            style={styles.legend}
          >
            <NativeText style={inside ? styles.accent : undefined}>
              {bands.fullRateLabel}
            </NativeText>
            {` on first ${bands.limitLabel}`}
          </Text>
          <Text
            className={inside ? 'font-normal text-white/70' : 'font-normal text-white/40'}
            style={styles.caption}
          >
            {`${bands.fullRateSpentLabel} spent`}
          </Text>
        </View>
        <View className="min-w-0 flex-[4] gap-0.5">
          <Text
            className={inside ? 'font-medium text-white/50' : 'font-medium text-white'}
            style={styles.legend}
          >
            <NativeText style={inside ? undefined : styles.accent}>
              {bands.baseRateLabel}
            </NativeText>
            {' on the rest'}
          </Text>
          <Text
            className={inside ? 'font-normal text-white/40' : 'font-normal text-white/70'}
            style={styles.caption}
          >
            {inside ? `After ${bands.limitLabel}` : `${bands.baseRateSpentLabel} spent`}
          </Text>
        </View>
      </View>

      {bands.previousTermsUntilLabel && (
        <Text className="font-normal text-white/50" style={styles.caption}>
          {`Your previous terms apply until ${bands.previousTermsUntilLabel}`}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  caption: { fontFamily: 'MonaSans_400Regular', fontSize: 14, lineHeight: 18 },
  legend: { fontFamily: 'MonaSans_500Medium', fontSize: 16, lineHeight: 20, fontWeight: 'normal' },
  accent: { color: FILL_COLORS[1] },
  trackGap: { gap: TRACK_GAP },
  firstTrack: { flex: 5, backgroundColor: REST_COLORS[0] },
  restTrack: { flex: 4, height: 12, borderRadius: 6, overflow: 'hidden' },
  fill: { height: 12, borderRadius: 6 },
  marker: { position: 'absolute', top: 0, width: MARKER_SIZE, height: MARKER_SIZE },
});

export default CashbackBandsProgress;
