import { type PropsWithChildren, useId, useState } from 'react';
import { type LayoutRectangle, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Image } from 'expo-image';

import { cn } from '@/lib/utils';

const greenWash = require('@/assets/images/rewards-summary/green-wash.svg');
const greenHighlight = require('@/assets/images/rewards-summary/green-highlight.svg');

const GreenStatsOutline = () => {
  const gradientId = useId();
  const [bounds, setBounds] = useState<LayoutRectangle>();
  let outline = null;

  if (bounds?.width && bounds.height) {
    const { width, height } = bounds;
    // The first row of Figma's gradient transform maps normalized card coordinates to the stop
    // position. Resolve that projection in card units so Android renders the same diagonal fade.
    const gradientX = 1.37531638 / width;
    const gradientY = -0.4998152 / height;
    const gradientLengthSquared = gradientX ** 2 + gradientY ** 2;
    const startX = 0.3837032 / gradientX;

    outline = (
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient
            id={gradientId}
            gradientUnits="userSpaceOnUse"
            x1={startX}
            y1={0}
            x2={startX + gradientX / gradientLengthSquared}
            y2={gradientY / gradientLengthSquared}
          >
            <Stop offset={0.341727} stopColor="#94F27F" stopOpacity={0} />
            <Stop offset={1} stopColor="#94F27F" stopOpacity={0.2} />
          </LinearGradient>
        </Defs>
        <Rect
          x={0.5}
          y={0.5}
          width={width - 1}
          height={height - 1}
          rx={19.5}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={1}
        />
      </Svg>
    );
  }

  return (
    <View style={StyleSheet.absoluteFill} onLayout={event => setBounds(event.nativeEvent.layout)}>
      {outline}
    </View>
  );
};

export default function GreenStatsCard({
  children,
  className,
}: PropsWithChildren<{ className?: string }>) {
  return (
    <View className={cn('relative overflow-hidden rounded-twice bg-card p-px', className)}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image accessible={false} source={greenWash} style={styles.greenWash} />
        <Image accessible={false} source={greenHighlight} style={styles.greenHighlight} />
        <GreenStatsOutline />
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  // Anchor the clipped Figma artwork to the top-right corner as the card resizes.
  greenWash: {
    position: 'absolute',
    right: -206.66,
    top: -319.83,
    width: 440.348,
    height: 439.134,
    transform: [{ rotate: '12.21deg' }, { skewX: '0.12deg' }, { scaleY: -1 }],
  },
  greenHighlight: {
    position: 'absolute',
    right: -88.69,
    top: -60.82,
    width: 444.18,
    height: 87.9795,
    transform: [{ rotate: '10.41deg' }, { skewX: '0.11deg' }, { scaleY: -1 }],
  },
});
