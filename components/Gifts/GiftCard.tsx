import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { giftArt, giftTheme } from '@/components/Gifts/giftThemes';
import { Text } from '@/components/ui/text';

/** The card's size as drawn. Everything on it is laid out at this size and scaled. */
export const GIFT_CARD = { width: 387, height: 212 };

/** The design's 151° gradient, as the two points expo-linear-gradient wants. */
const CARD_GRADIENT = { start: { x: 0.266, y: -0.27 }, end: { x: 0.734, y: 1.27 } };

/**
 * The gift card: the amount and note on the gift's colours. `isOpened` is how it
 * comes out of the box, with the Solid logo where the unopened gift was.
 */
export function GiftCard({
  theme: themeId,
  amount,
  message,
  width,
  isOpened = false,
}: {
  theme: string;
  amount: string;
  message?: string;
  width: number;
  isOpened?: boolean;
}) {
  const theme = giftTheme(themeId);
  const s = width / GIFT_CARD.width;
  return (
    <View
      accessible
      accessibilityLabel={`A gift for you, ${amount}${message ? `. ${message}` : ''}`}
      style={[
        styles.card,
        {
          width,
          height: GIFT_CARD.height * s,
          borderRadius: 28 * s,
          borderWidth: s,
        },
      ]}
    >
      <LinearGradient
        colors={theme.colors}
        locations={[0.14286, 0.85714]}
        {...CARD_GRADIENT}
        style={StyleSheet.absoluteFill}
      />
      <Image
        source={isOpened ? giftArt('opened-card-glow.svg') : theme.cardGlow}
        alt=""
        contentFit="fill"
        style={{
          position: 'absolute',
          left: 149 * s,
          top: -31 * s,
          width: 300 * s,
          height: 300 * s,
        }}
      />
      {isOpened ? (
        <Image
          source={giftArt('solid-logo.png')}
          alt=""
          contentFit="contain"
          style={{
            position: 'absolute',
            right: 22 * s,
            top: 22 * s,
            width: 82.2 * s,
            height: 24.3 * s,
          }}
        />
      ) : (
        <Image
          source={theme.box}
          alt=""
          contentFit="contain"
          style={{
            position: 'absolute',
            left: 191 * s,
            top: 19 * s,
            width: 186 * s,
            height: 206 * s,
          }}
        />
      )}
      <Text
        maxFontSizeMultiplier={1}
        className="font-medium text-white/80"
        style={{ position: 'absolute', left: 23 * s, top: 23 * s, fontSize: 15 * s }}
      >
        A gift for you
      </Text>
      <Text
        maxFontSizeMultiplier={1}
        numberOfLines={1}
        className="font-semibold text-white"
        style={{
          position: 'absolute',
          left: 22 * s,
          top: 80 * s,
          fontSize: 44 * s,
          lineHeight: 53 * s,
          letterSpacing: -0.88 * s,
        }}
      >
        {amount}
      </Text>
      {!!message && (
        <Text
          maxFontSizeMultiplier={1}
          numberOfLines={3}
          className="font-medium text-white/80"
          style={{
            position: 'absolute',
            left: 23 * s,
            top: 143 * s,
            width: (isOpened ? 330 : 164) * s,
            fontSize: 14 * s,
            lineHeight: 19 * s,
          }}
        >
          {message}
        </Text>
      )}
    </View>
  );
}

/** The gift in a list row. */
export function GiftThumbnail({ theme: themeId }: { theme: string }) {
  const theme = giftTheme(themeId);
  return (
    <View style={styles.thumbnail}>
      <LinearGradient
        colors={theme.colors}
        locations={[0.14286, 0.85714]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Image source={theme.box} alt="" contentFit="contain" style={styles.thumbnailGift} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderColor: '#FFFFFF52', overflow: 'hidden' },
  thumbnail: { borderRadius: 16, height: 52, overflow: 'hidden', width: 52 },
  thumbnailGift: { height: 44, left: 6, position: 'absolute', top: 4, width: 40 },
});
