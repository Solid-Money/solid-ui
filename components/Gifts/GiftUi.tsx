import { type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Image, type ImageSource } from 'expo-image';

import { giftArt } from '@/components/Gifts/giftThemes';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

/** The gift screens' own icons, drawn at the size they were exported in. */
const ICONS = {
  x: { source: giftArt('icon-x.svg'), size: 20 },
  'x-small': { source: giftArt('icon-x-small.svg'), size: 14 },
  msg: { source: giftArt('icon-msg.svg'), size: 20 },
  link: { source: giftArt('icon-link.svg'), size: 20 },
  'link-warning': { source: giftArt('icon-link-warning.svg'), size: 18 },
  key: { source: giftArt('icon-key.svg'), size: 20 },
  copy: { source: giftArt('icon-copy.svg'), size: 18 },
  share: { source: giftArt('icon-share.svg'), size: 20 },
  plus: { source: giftArt('icon-plus.svg'), size: 20 },
  'check-green': { source: giftArt('icon-check-green.svg'), size: 30 },
  'check-black': { source: giftArt('icon-check-black.svg'), size: 18 },
} satisfies Record<string, { source: ImageSource; size: number }>;

export type GiftIconName = keyof typeof ICONS;

export function GiftIcon({ name }: { name: GiftIconName }) {
  const { source, size } = ICONS[name];
  return <Image source={source} alt="" contentFit="fill" style={{ width: size, height: size }} />;
}

/** The round buttons in a gift screen's top corners. */
export function GiftIconButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="h-11 w-11 items-center justify-center rounded-full bg-[#2A2A2A] active:scale-95 active:opacity-80 web:transition-all web:hover:bg-[#343434]"
    >
      {children}
    </Pressable>
  );
}

export function GiftButton({
  label,
  onPress,
  icon,
  variant = 'primary',
  isLoading,
  disabled,
}: {
  label: string;
  onPress: () => void;
  icon?: GiftIconName;
  /** `quiet` is the second button on the take-back sheet, which is itself #1C1C1C. */
  variant?: 'primary' | 'secondary' | 'quiet';
  isLoading?: boolean;
  disabled?: boolean;
}) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!isLoading }}
      disabled={disabled || isLoading}
      onPress={onPress}
      className={cn(
        'h-14 w-full flex-row items-center justify-center gap-2 rounded-full px-6 active:opacity-80 web:transition-opacity web:enabled:hover:opacity-90',
        isPrimary ? 'bg-white' : variant === 'quiet' ? 'bg-white/[0.08]' : 'bg-[#1C1C1C]',
        disabled && 'opacity-40',
      )}
    >
      {isLoading ? (
        <ActivityIndicator color={isPrimary ? '#000000' : '#FFFFFF'} />
      ) : (
        <>
          {icon && <GiftIcon name={icon} />}
          <Text
            numberOfLines={1}
            className={cn('text-[16px] font-bold', isPrimary ? 'text-black' : 'text-white')}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const CHIP = {
  green: { box: 'bg-[#94F27F26]', text: 'text-[#94F27F]' },
  yellow: { box: 'bg-[#FFD15126]', text: 'text-[#FFD151]' },
  neutral: { box: 'bg-white/10', text: 'text-white/75' },
} as const;

export function GiftChip({ label, tone }: { label: string; tone: keyof typeof CHIP }) {
  return (
    <View className={cn('self-start rounded-full px-[11px] py-1', CHIP[tone].box)}>
      <Text numberOfLines={1} className={cn('text-[13px] font-semibold', CHIP[tone].text)}>
        {label}
      </Text>
    </View>
  );
}

/** The token logos the design draws: USDC, and soUSD with its yield badge. */
export function GiftTokenIcon({ symbol, size = 36 }: { symbol: string; size?: number }) {
  const scale = size / 36;
  if (symbol === 'USDC') {
    return (
      <Image
        source={giftArt('token-usdc.svg')}
        alt=""
        contentFit="fill"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <View style={{ width: size, height: size }}>
      <View
        className="items-center justify-center rounded-full bg-[#2F2F2F]"
        style={{ width: size, height: size }}
      >
        <Image
          source={giftArt('sousd-glyph.svg')}
          alt=""
          contentFit="fill"
          style={{ width: 10.6927 * scale, height: 21.1105 * scale }}
        />
      </View>
      <Image
        source={giftArt('sousd-badge.svg')}
        alt=""
        contentFit="fill"
        style={{
          position: 'absolute',
          right: 0,
          bottom: 0,
          width: 15.75 * scale,
          height: 15.75 * scale,
        }}
      />
    </View>
  );
}

export function SolidLogo({ width = 105 }: { width?: number }) {
  return (
    <Image
      source={giftArt('solid-logo.png')}
      alt="Solid"
      contentFit="contain"
      style={{ width, height: (width * 124) / 420 }}
    />
  );
}
