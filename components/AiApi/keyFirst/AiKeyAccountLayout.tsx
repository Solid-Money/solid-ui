import { type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { ArrowLeft, Check } from 'lucide-react-native';

import AiApiHeroOrbit from '@/components/AiApi/AiApiHeroOrbit';
import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import { Text } from '@/components/ui/text';
import { useDimension } from '@/hooks/useDimension';
import { getAsset } from '@/lib/assets';
import { cn } from '@/lib/utils';

const POINTS = [
  'Claude, GPT, Gemini and hundreds more',
  'One balance for chat and your apps',
  'Log in from any device',
];
const STEPS = ['Your email', 'Your API key'];

const Hero = () => (
  <View className="w-[41.667%] justify-between overflow-hidden bg-[#181818] px-14 pb-14 pt-10">
    <View className="flex-row gap-[8.5px]">
      <Image
        source={getAsset('images/ai-api/page/solid-mark.svg')}
        style={{ width: 24, height: 27.5, marginTop: 3.5 }}
      />
      <Image
        source={getAsset('images/ai-api/page/solid-word.svg')}
        style={{ width: 72.5, height: 28.5 }}
        accessibilityLabel="Solid"
      />
    </View>
    <AiApiHeroOrbit maxScale={1.3} />
    <View className="gap-5">
      <Text className="text-[28px] font-semibold leading-[34px] text-[#faf6f0]">
        One key for every AI model
      </Text>
      <View className="gap-3.5">
        {POINTS.map(point => (
          <View key={point} className="flex-row items-center gap-3">
            <View className="h-[26px] w-[26px] items-center justify-center rounded-full bg-brand/[0.16]">
              <Check size={14} color={AI_API_BRAND} />
            </View>
            <Text className="flex-1 text-[16px] text-[#faf6f0]/80">{point}</Text>
          </View>
        ))}
      </View>
    </View>
  </View>
);

const Steps = ({ current }: { current: 1 | 2 }) => (
  <View
    accessible
    accessibilityLabel={`Step ${current} of ${STEPS.length}: ${STEPS[current - 1]}`}
    className="flex-row items-center justify-center gap-2.5"
  >
    {STEPS.map((label, index) => {
      const active = index + 1 === current;
      return (
        <View key={label} className="flex-row items-center gap-2.5">
          {index > 0 ? <View className="h-px w-7 bg-white/20" /> : null}
          {/* Inline colours, not classes: see LIMIT_LABEL in AiApiPrimitives.tsx. */}
          <View
            className="h-6 w-6 items-center justify-center rounded-full"
            style={{ backgroundColor: active ? '#FFFFFF' : 'rgba(255,255,255,0.1)' }}
          >
            <Text
              className="text-[13px] font-semibold"
              style={{ color: active ? '#0F120F' : 'rgba(255,255,255,0.5)' }}
            >
              {index + 1}
            </Text>
          </View>
          <Text
            className="text-[14px]"
            style={{
              color: active ? '#FFFFFF' : 'rgba(255,255,255,0.5)',
              fontFamily: active ? 'MonaSans_600SemiBold' : 'MonaSans_500Medium',
            }}
          >
            {label}
          </Text>
        </View>
      );
    })}
  </View>
);

export const AiKeyTitle = ({ title, children }: { title: string; children?: ReactNode }) => (
  <View className="gap-2.5" accessibilityLiveRegion="polite">
    <Text
      accessibilityRole="header"
      className="text-center text-[28px] font-semibold leading-[34px] tracking-[-0.6px] text-[#faf6f0] md:text-[32px] md:leading-[38px]"
    >
      {title}
    </Text>
    {children ? (
      <Text className="text-center text-[16px] leading-[23px] text-[#faf6f0]/60">{children}</Text>
    ) : null}
  </View>
);

/** The disc over a step's title. */
export const AiKeyBadge = ({
  size = 88,
  solid = false,
  children,
}: {
  size?: number;
  /** Filled, for a step that needs something from the user. */
  solid?: boolean;
  children: ReactNode;
}) => (
  <View
    className={cn(
      'items-center justify-center self-center rounded-full',
      solid ? 'bg-brand' : 'bg-brand/[0.14]',
    )}
    style={{ width: size, height: size }}
  >
    {children}
  </View>
);

/** The page between "Get API key" and the key: an email, and the link sent to it. */
const AiKeyAccountLayout = ({
  step,
  name,
  onBack,
  children,
}: {
  step: 1 | 2;
  /** What is on the page. It fades in each time this changes. */
  name: string;
  onBack?: () => void;
  children: ReactNode;
}) => {
  const { isDesktop } = useDimension();
  return (
    <SafeAreaView className="flex-1 flex-row bg-[#111]">
      {isDesktop ? <Hero /> : null}
      <View className="flex-1">
        <View
          className={
            isDesktop ? 'h-[76px] px-10 pt-9' : 'h-[60px] flex-row items-center gap-3 px-4 pt-4'
          }
        >
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={onBack}
              className={cn(
                'flex-row items-center justify-center self-start rounded-full bg-white/[0.08] active:opacity-70 web:hover:bg-white/[0.14]',
                isDesktop ? 'h-10 gap-2 px-4' : 'h-11 w-11',
              )}
            >
              <ArrowLeft size={isDesktop ? 15 : 18} color="white" />
              {isDesktop ? <Text className="text-[14px] font-medium text-white">Back</Text> : null}
            </Pressable>
          ) : null}
          {isDesktop ? null : (
            <View className="flex-1 items-end">
              <Steps current={step} />
            </View>
          )}
        </View>
        <ScrollView
          className="flex-1"
          contentContainerClassName={cn(
            'flex-grow items-center',
            isDesktop ? 'justify-center px-6 pb-[76px] pt-6' : 'px-4 pb-10 pt-9',
          )}
          keyboardShouldPersistTaps="handled"
        >
          <View className="w-full max-w-[420px] gap-7">
            {isDesktop ? <Steps current={step} /> : null}
            {/* Its look is in `style`: on the web an animated view drops classes. */}
            <Animated.View
              key={name}
              entering={FadeInDown.duration(260)}
              style={{ width: '100%', gap: 28 }}
            >
              {children}
            </Animated.View>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
};

export default AiKeyAccountLayout;
