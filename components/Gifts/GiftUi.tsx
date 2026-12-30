import { type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Image, type ImageSource } from 'expo-image';

import { giftArt } from '@/components/Gifts/giftThemes';
import { Text } from '@/components/ui/text';
import { getAsset } from '@/lib/assets';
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

/** A picked chip is white: its text says so in the style itself, where no class can win over it. */
export const chipTextColor = (isSelected: boolean) => ({
  color: isSelected ? '#000000' : '#FFFFFF',
});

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

const TOKEN_ICONS: Record<string, ImageSource> = {
  USDC: giftArt('token-usdc.svg'),
  soUSD: getAsset('images/sousd-4x.png'),
  EURC: getAsset('images/eurc.png'),
  soEUR: getAsset('images/soeur-4x.png'),
};

export function GiftTokenIcon({ symbol, size = 36 }: { symbol: string; size?: number }) {
  return (
    <Image
      source={TOKEN_ICONS[symbol]}
      alt=""
      contentFit="contain"
      style={{ width: size, height: size }}
    />
  );
}

/** A line about the bonus, with what it pays picked out in green. */
export function BonusText({ text, className }: { text: string; className?: string }) {
  return (
    <Text className={className}>
      {text.split(/(\$\d+(?:[.,]\d+)*(?: in FUSE)?)/).map((part, index) =>
        // Every other part is a captured amount.
        index % 2 ? (
          <Text key={index} className="text-[#94F27F]">
            {part}
          </Text>
        ) : (
          part
        ),
      )}
    </Text>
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
