import { type ReactNode, useRef, useState } from 'react';
import { Platform, Pressable, View, type ViewStyle } from 'react-native';
import Animated, { FadeIn, FadeInLeft, FadeInRight } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { ArrowLeft } from 'lucide-react-native';

import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import { WorkspaceCopyButton } from '@/components/AiApi/workspace/AiWorkspaceParts';
import { Text } from '@/components/ui/text';
import { type AssetPath, getAsset } from '@/lib/assets';
import { cn } from '@/lib/utils';

export const SheetImage = ({
  source,
  width,
  height = width,
}: {
  source: AssetPath;
  width: number;
  height?: number;
}) => <Image source={getAsset(source)} style={{ width, height }} contentFit="contain" />;

/** What a step is called, with the way back to the one before. */
export const StepTitle = ({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack?: () => void;
  children?: ReactNode;
}) => (
  <View className="gap-2">
    {/* Clear of the popup's own close button. */}
    <View className="min-h-9 flex-row items-center gap-3 pr-12">
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={onBack}
          hitSlop={6}
          className="h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] active:opacity-70 web:hover:bg-white/[0.14]"
        >
          <ArrowLeft size={16} color="white" />
        </Pressable>
      ) : null}
      <Text
        accessibilityRole="header"
        className="flex-1 text-[22px] font-semibold leading-[28px] text-white"
      >
        {title}
      </Text>
    </View>
    {children ? <Text className="text-[15px] leading-[21px] text-white/65">{children}</Text> : null}
  </View>
);

export const Label = ({ children }: { children: string }) => (
  <Text className="text-[13px] text-white/60">{children}</Text>
);

/** One of a list to choose from: a way to pay, or a network. */
export const OptionRow = ({
  icon,
  title,
  subtitle,
  checked,
  disabled = false,
  onPress,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="radio"
    accessibilityLabel={`${title}, ${subtitle}`}
    accessibilityState={{ checked, disabled }}
    aria-checked={checked}
    disabled={disabled}
    onPress={onPress}
    className="flex-row items-center gap-3.5 rounded-2xl bg-[#2B2B2B] px-4 py-3 active:opacity-80 web:transition-colors web:hover:bg-[#313131]"
    // Always there, so choosing one doesn't move the rest.
    style={{
      borderWidth: 1.5,
      borderColor: checked ? AI_API_BRAND : 'transparent',
      opacity: disabled ? 0.5 : 1,
    }}
  >
    {icon}
    <View className="flex-1 gap-0.5">
      <Text className="text-[15px] font-semibold text-white">{title}</Text>
      <Text className="text-[13px] text-white/60">{subtitle}</Text>
    </View>
    {checked ? (
      <SheetImage source="images/ai-api/pay/radio-on.svg" width={22} />
    ) : (
      <View
        className="h-[22px] w-[22px] rounded-full"
        style={{ borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)' }}
      />
    )}
  </Pressable>
);

/** The round tile a way to pay is shown by. */
export const PayTile = ({
  color = 'rgba(255,255,255,0.08)',
  children,
}: {
  color?: string;
  children: ReactNode;
}) => (
  <View
    className="h-10 w-10 items-center justify-center rounded-full"
    style={{ backgroundColor: color }}
  >
    {children}
  </View>
);

/** A value to copy: an address, or an amount. */
export const CopyField = ({
  label,
  value,
  copy,
}: {
  label: string;
  value: string;
  /** What is copied, when there is something to. */
  copy?: string;
}) => (
  <View className="flex-row items-center gap-3 rounded-2xl bg-[#2B2B2B] py-3 pl-4 pr-3">
    <View className="flex-1 gap-1">
      <Text className="text-[13px] text-white/60">{label}</Text>
      <Text className="text-[15px] font-semibold text-white" selectable>
        {value}
      </Text>
    </View>
    {copy ? <WorkspaceCopyButton text={copy} label={`Copy the ${label.toLowerCase()}`} /> : null}
  </View>
);

export const InfoRow = ({
  label,
  value,
  green = false,
}: {
  label: string;
  value: string;
  green?: boolean;
}) => (
  <View className="flex-row items-center justify-between gap-3">
    <Text className="text-[14px] text-white/60">{label}</Text>
    <Text className="text-[15px] font-semibold" style={{ color: green ? '#94F27F' : '#FFFFFF' }}>
      {value}
    </Text>
  </View>
);

export const InfoCard = ({ children }: { children: ReactNode }) => (
  <View className="gap-3.5 rounded-2xl bg-[#2B2B2B] p-[18px]">{children}</View>
);

/** That the page is still looking, while a payment is made somewhere else. */
export const Waiting = ({ children }: { children: string }) => (
  <View
    accessibilityLiveRegion="polite"
    className="flex-row items-center justify-center gap-2 web:animate-pulse"
  >
    <SheetImage source="images/ai-api/pay/dot.svg" width={8} />
    <Text className="shrink text-center text-[13px] text-white/65">{children}</Text>
  </View>
);

export type ProgressState = 'done' | 'now' | 'next';
const PROGRESS_ICONS: Record<ProgressState, AssetPath> = {
  done: 'images/ai-api/pay/step-done.svg',
  now: 'images/ai-api/pay/step-now.svg',
  next: 'images/ai-api/pay/step-next.svg',
};

export const ProgressRow = ({ state, children }: { state: ProgressState; children: string }) => (
  <View className={cn('flex-row items-center gap-3', state === 'now' && 'web:animate-pulse')}>
    {/* Fades in as it changes, in the same place. */}
    <Animated.View key={state} entering={FadeIn.duration(250)}>
      <SheetImage source={PROGRESS_ICONS[state]} width={14} />
    </Animated.View>
    <Text
      className="flex-1 text-[14px] leading-5"
      style={{ color: state === 'next' ? 'rgba(255,255,255,0.5)' : '#FFFFFF' }}
    >
      {children}
    </Text>
  </View>
);

/** Room for the focus ring, which the clipping below would cut. */
const RING = 4;
const FOLLOW = (
  Platform.OS === 'web'
    ? {
        transitionProperty: 'height',
        transitionDuration: '240ms',
        transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
      }
    : {}
) as ViewStyle;

/**
 * One step of the popup taking the place of another: it slides in from the side
 * it is on, and the popup grows or shrinks to it.
 */
export const StepSlide = ({
  name,
  back,
  children,
}: {
  name: string;
  /** Going back, so from the other side. */
  back: boolean;
  children: ReactNode;
}) => {
  const [height, setHeight] = useState<number | null>(null);
  // The first one comes with the popup, which has its own way in.
  const first = useRef(name);
  const moved = useRef(false);
  if (name !== first.current) moved.current = true;
  const entering = back ? FadeInLeft : FadeInRight;
  return (
    <View
      style={[
        { overflow: 'hidden', margin: -RING, padding: RING },
        height === null ? null : { height: height + RING * 2 },
        FOLLOW,
      ]}
    >
      <View onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}>
        {/* Its look is in `style`: on the web an animated view drops classes. */}
        <Animated.View
          key={name}
          entering={moved.current ? entering.duration(220) : undefined}
          style={{ width: '100%', gap: 22 }}
        >
          {children}
        </Animated.View>
      </View>
    </View>
  );
};
