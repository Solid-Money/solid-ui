import { StyleSheet, View } from 'react-native';
import { Image, type ImageProps } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { Text } from '@/components/ui/text';
import { getAsset } from '@/lib/assets';

interface CardGlyphBadgeProps {
  last4?: string;
  scale: number;
  artwork: { source: ImageProps['source']; width: number; height: number };
}

const CardGlyphBadge = ({ last4, scale, artwork }: CardGlyphBadgeProps) => {
  // The pill sits 20 points in from the card body, inside the artwork's shadow.
  const left = 44 * scale;
  const bottom = 47 * scale;
  const height = 40 * scale;
  const radius = height / 2;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.badge,
        {
          left,
          bottom,
          height,
          borderRadius: radius,
          width: (last4 ? 107 : 60) * scale,
          paddingLeft: 15 * scale,
          gap: 6 * scale,
        },
      ]}
    >
      {/* Blur the same patch of artwork under the pill on all three tiers. */}
      <Image
        source={artwork.source}
        blurRadius={Math.max(1, Math.round(5 * scale))}
        contentFit="contain"
        style={{
          position: 'absolute',
          left: -left,
          bottom: -bottom,
          width: artwork.width,
          height: artwork.height,
        }}
      />
      <LinearGradient
        colors={['rgba(255,255,255,0.13)', 'rgba(255,255,255,0.07)']}
        style={[StyleSheet.absoluteFill, styles.rim, { borderRadius: radius }]}
      />
      <Image
        source={getAsset('images/visa-platinum/mask-dots.svg')}
        style={{ width: 31 * scale, height: 4 * scale }}
      />
      {last4 ? (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.digits, { fontSize: 16 * scale, lineHeight: 18 * scale }]}
        >
          {last4}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    alignItems: 'center',
    flexDirection: 'row',
    overflow: 'hidden',
  },
  rim: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)' },
  digits: { color: '#ffffff', fontFamily: 'MonaSans_500Medium', flexShrink: 1 },
});

export default CardGlyphBadge;
