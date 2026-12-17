import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import CardGlyphBadge from '@/components/Card/NewCardDetails/CardGlyphBadge';
import { Text } from '@/components/ui/text';
import { type AssetPath, getAsset } from '@/lib/assets';
import { getTierDisplayName } from '@/lib/tierNames';
import { RewardsTier } from '@/lib/types';

// All faces share the same bounds, including the shadow used by the card hero.
export const NEW_CARD_ASPECT_RATIO = 861 / 555;
const DESIGN_ART_WIDTH = 430.5;

// The Figma texture and contour layers are composited with the tier and Visa marks
// so their blend and opacity match across platforms.
const CARD_FACES = {
  [RewardsTier.CORE]: {
    art: 'images/visa-platinum/core.webp',
    backArt: 'images/visa-platinum/core-back.webp',
    labelColor: 'rgba(134,238,114,0.7)',
  },
  [RewardsTier.PRIME]: {
    art: 'images/visa-platinum/prime.webp',
    backArt: 'images/visa-platinum/prime-back.webp',
    labelColor: 'rgba(195,201,207,0.9)',
  },
  [RewardsTier.ULTRA]: {
    art: 'images/visa-platinum/ultra.webp',
    backArt: 'images/visa-platinum/ultra-back.webp',
    labelColor: 'rgba(214,198,140,0.9)',
  },
} as const satisfies Record<
  RewardsTier,
  { art: AssetPath; backArt: AssetPath; labelColor: string }
>;

interface NewCardArtProps {
  tier?: RewardsTier;
  /** Last 4 digits shown on the glyph badge (front only). */
  last4?: string;
  /** The hero already knows the width of the clone before its first render. */
  measuredWidth?: number;
  /** The existing flipped face with the revealed card details. */
  overlay?: ReactNode;
}

const NewCardArt = ({
  tier = RewardsTier.CORE,
  last4,
  measuredWidth,
  overlay,
}: NewCardArtProps) => {
  const [width, setWidth] = useState(0);
  const artworkWidth = measuredWidth ?? width;
  const scale = artworkWidth / DESIGN_ART_WIDTH;
  const activeTier = CARD_FACES[tier] ? tier : RewardsTier.CORE;
  const face = CARD_FACES[activeTier];

  if (overlay) {
    return (
      <View style={styles.box}>
        <Image
          source={getAsset(face.backArt)}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
        />
        {overlay}
      </View>
    );
  }

  const name = getTierDisplayName(activeTier);
  const source = getAsset(face.art);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Solid Visa Platinum card, ${name}${last4 ? `, ending in ${last4}` : ''}`}
      onLayout={
        measuredWidth === undefined ? event => setWidth(event.nativeEvent.layout.width) : undefined
      }
      style={styles.box}
    >
      <Image source={source} style={StyleSheet.absoluteFill} contentFit="contain" />
      {scale > 0 && (
        <>
          <Text
            numberOfLines={1}
            style={[
              styles.tier,
              {
                color: face.labelColor,
                left: 70 * scale,
                top: 42.5 * scale,
                fontSize: 16 * scale,
                lineHeight: 18 * scale,
              },
            ]}
          >
            {name}
          </Text>
          <CardGlyphBadge
            last4={last4}
            scale={scale}
            artwork={{ source, width: artworkWidth, height: artworkWidth / NEW_CARD_ASPECT_RATIO }}
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { width: '100%', aspectRatio: NEW_CARD_ASPECT_RATIO },
  tier: { position: 'absolute', fontFamily: 'MonaSans_500Medium' },
});

export default NewCardArt;
