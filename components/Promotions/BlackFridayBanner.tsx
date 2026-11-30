import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { Text } from '@/components/ui/text';

const artwork = require('@/assets/images/black-friday/banner.webp');
const closeIcon = require('@/assets/images/black-friday/dismiss.svg');
const BANNER_RADIUS = 15.888;

export default function BlackFridayBanner({
  onDismiss,
  onPress,
}: {
  onDismiss?: () => void;
  onPress: () => void;
}) {
  return (
    <View style={styles.banner}>
      <Image aria-hidden source={artwork} style={styles.artwork} contentFit="fill" />
      <Pressable
        accessibilityLabel="Black Friday. 30% off tiers!"
        accessibilityRole="button"
        onPress={onPress}
        style={styles.offerButton}
      >
        <Text
          className="font-extrabold text-white"
          maxFontSizeMultiplier={1.15}
          numberOfLines={1}
          style={[styles.title, styles.heading]}
        >
          BLACK FRIDAY
        </Text>
        <Text
          className="font-extrabold text-[#DDD2A5]"
          maxFontSizeMultiplier={1.15}
          numberOfLines={1}
          style={[styles.title, styles.discount]}
        >
          30% OFF TIERS!
        </Text>
      </Pressable>
      {onDismiss && (
        <Pressable
          accessibilityLabel="Dismiss Black Friday promotion"
          accessibilityRole="button"
          onPress={onDismiss}
          style={styles.dismiss}
        >
          <Image aria-hidden source={closeIcon} style={styles.dismissIcon} contentFit="fill" />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    alignSelf: 'stretch',
    borderRadius: BANNER_RADIUS,
    height: 86,
    overflow: 'hidden',
  },
  artwork: {
    ...StyleSheet.absoluteFillObject,
    // Crop the cards at the right edge on narrow screens to keep the text clear.
    minWidth: 350,
  },
  offerButton: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: BANNER_RADIUS,
    boxShadow: 'inset 1px 1px 0.45px -0.47px rgba(255,255,255,0.4)',
  },
  title: {
    fontFamily: 'MonaSans_800ExtraBold',
    fontSize: 22,
    left: 22,
    lineHeight: 31,
    position: 'absolute',
    right: 42,
  },
  heading: {
    top: 15,
  },
  discount: {
    top: 39,
  },
  dismiss: {
    alignItems: 'center',
    height: 44,
    paddingRight: 9,
    paddingTop: 8,
    position: 'absolute',
    right: 0,
    top: 0,
    width: 44,
  },
  dismissIcon: {
    height: 20,
    width: 20,
    alignSelf: 'flex-end',
  },
});
