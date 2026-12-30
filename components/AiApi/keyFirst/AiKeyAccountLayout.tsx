import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';

import AiApiHeroOrbit from '@/components/AiApi/AiApiHeroOrbit';
import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { useDimension } from '@/hooks/useDimension';
import { getAsset } from '@/lib/assets';
import { isSignupGoingTo } from '@/lib/signupDestination';
import { cn } from '@/lib/utils';
import { useSignupFlowStore } from '@/store/useSignupFlowStore';
import { useUserStore } from '@/store/useUserStore';

const POINTS = [
  'Same key, same setup after you register',
  'One balance for chat and your apps',
  'Log in from any device',
];

const Hero = () => (
  <View className="w-[41.5%] justify-between overflow-hidden bg-[#1A1A1A] p-14">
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
      <Text className="text-[28px] font-semibold text-white">Your API key is saved</Text>
      <View className="gap-3.5">
        {POINTS.map(point => (
          <View key={point} className="flex-row items-center gap-3">
            <View className="h-[26px] w-[26px] items-center justify-center rounded-full bg-brand/20">
              <Check size={14} color={AI_API_BRAND} />
            </View>
            <Text className="flex-1 text-[16px] text-white/80">{point}</Text>
          </View>
        ))}
      </View>
    </View>
  </View>
);

const Step = ({ number, label, active }: { number: number; label: string; active: boolean }) => (
  <View className="flex-row items-center gap-2.5">
    <View
      className={cn(
        'h-6 w-6 items-center justify-center rounded-full',
        active ? 'bg-white' : 'bg-white/10',
      )}
    >
      <Text className={cn('text-[13px] font-semibold', active ? 'text-black' : 'text-white/50')}>
        {number}
      </Text>
    </View>
    <Text className={cn('text-[14px]', active ? 'font-semibold text-white' : 'text-white/50')}>
      {label}
    </Text>
  </View>
);

/**
 * Whether this sign-up began from an API key, and ends back there. Read once:
 * the last step clears it just before it leaves, and the screen drawn while it
 * leaves is a new one.
 */
export const useIsAiKeySignup = () =>
  useState(
    () =>
      useUserStore.getState().redirectFrom === String(path.AI_KEY_ACCOUNT) ||
      isSignupGoingTo(String(path.AI_KEY_ACCOUNT)),
  )[0];

const backToKey = () => {
  // A later login, from anywhere else, must not end in this flow.
  useUserStore.getState().setRedirectFrom(null);
  useSignupFlowStore.getState().setFromAiKey(false);
  router.replace(path.AI_KEY_DASHBOARD);
};

export const AiKeyTitle = ({ title, children }: { title: string; children?: ReactNode }) => (
  <View className="mb-8 gap-3">
    <Text
      accessibilityRole="header"
      className="text-center text-[30px] font-semibold leading-[36px] tracking-[-0.8px] text-white"
    >
      {title}
    </Text>
    {children ? (
      <Text className="text-center text-[16px] leading-[23px] text-white/60">{children}</Text>
    ) : null}
  </View>
);

/** The green disc over a step's title. */
export const AiKeyBadge = ({ children }: { children: ReactNode }) => (
  <View className="mb-8 h-[88px] w-[88px] items-center justify-center self-center rounded-full bg-brand/20">
    {children}
  </View>
);

/** The frame of the steps between a key and its first top-up. */
const AiKeyAccountLayout = ({
  step,
  canLeave = true,
  children,
}: {
  /** The step under way, before "Top up". */
  step: string;
  /** Off while an account is being made, which would go on without the page. */
  canLeave?: boolean;
  children: ReactNode;
}) => {
  const { isDesktop } = useDimension();
  return (
    <SafeAreaView className="flex-1 flex-row bg-[#111]">
      {isDesktop ? <Hero /> : null}
      <View className="flex-1">
        <View className={isDesktop ? 'px-10 pt-9' : 'px-6 pt-4'}>
          {canLeave ? (
            <Pressable
              accessibilityRole="button"
              onPress={backToKey}
              className="h-10 flex-row items-center gap-2.5 self-start rounded-full bg-white/[0.08] px-4 active:opacity-70"
            >
              <ArrowLeft size={15} color="white" />
              <Text className="text-[14px] font-medium text-white">Back to your key</Text>
            </Pressable>
          ) : null}
        </View>
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow items-center justify-center px-6 py-10"
          keyboardShouldPersistTaps="handled"
        >
          <View className="w-full max-w-[420px]">
            <View className="mb-9 flex-row items-center justify-center gap-3">
              <Step number={1} label={step} active />
              <View className="h-px w-7 bg-white/20" />
              <Step number={2} label="Top up" active={false} />
            </View>
            {children}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
};

export default AiKeyAccountLayout;
