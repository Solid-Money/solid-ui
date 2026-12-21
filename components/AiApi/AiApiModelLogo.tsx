import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { Text } from '@/components/ui/text';

import { modelBrand } from './modelBrand';

import type { AiApiModel } from '@/lib/types/ai-api';

/** Figma's sheen on a coloured mark: white at 22% fading out by 60% of the way down. */
const SHEEN_COLORS = ['rgba(255, 255, 255, 0.22)', 'rgba(255, 255, 255, 0)'] as const;
const SHEEN_LOCATIONS = [0, 0.6] as const;

/**
 * A model's or company's logo in a circle with a hairline edge: the image
 * uploaded from the admin dashboard (Vercel Blob), loaded the same way on
 * iOS, Android and web. Without one, or when it fails to load, initials stand
 * in: the dashboard's for a company (`Mi`) on its colour, or else the
 * provider's first letter.
 */
const AiApiModelLogo = ({
  model,
  size = 32,
  initials,
  color,
}: {
  model: Pick<AiApiModel, 'name' | 'provider' | 'logoUrl'> & { id?: string };
  size?: number;
  /** One or two characters set in the dashboard, shown when there is no logo. */
  initials?: string;
  /** The colour behind the initials, `#FF6900`; the card grey when unset. */
  color?: string | null;
}) => {
  const [failedRemote, setFailedRemote] = useState<string | null>(null);
  const [failedBrand, setFailedBrand] = useState<number>();
  const remote = model.logoUrl && failedRemote !== model.logoUrl ? model.logoUrl : null;
  const brand =
    modelBrand(model.id ?? '') ?? modelBrand(model.name) ?? modelBrand(model.provider ?? '');
  const source = remote ? { uri: remote } : brand !== failedBrand ? brand : undefined;
  const imageSize =
    remote || source === require('@/assets/ai-brands/deepseek.png') ? size : size * 0.68;
  const letters = initials || (model.provider || model.name).trim().charAt(0).toUpperCase() || '?';

  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2 },
        !source && color ? { backgroundColor: color } : null,
      ]}
      className="items-center justify-center overflow-hidden border border-white/[0.12] bg-[#2A2A2A]"
    >
      {source ? (
        <Image
          source={source}
          style={{ width: imageSize, height: imageSize }}
          contentFit="cover"
          accessibilityIgnoresInvertColors
          onError={remote ? () => setFailedRemote(remote) : () => setFailedBrand(brand)}
        />
      ) : (
        <>
          {color ? (
            <LinearGradient
              colors={SHEEN_COLORS}
              locations={SHEEN_LOCATIONS}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
          ) : null}
          <Text
            // 13 on Figma's 32pt company marks, a touch larger for a lone letter elsewhere.
            style={{ fontSize: Math.round(size * (initials ? 0.41 : 0.44)) }}
            className="font-semibold text-white"
            accessible={false}
          >
            {letters}
          </Text>
        </>
      )}
    </View>
  );
};

export default AiApiModelLogo;
