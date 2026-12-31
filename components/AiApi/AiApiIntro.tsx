import { useId } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { KeyRound } from 'lucide-react-native';

import { Button } from '@/components/ui/button';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';

import AiApiHeroOrbit from './AiApiHeroOrbit';
import { AiApiIntroFaq, AiApiIntroSteps } from './AiApiIntroDetails';
import AiApiIntroModels from './AiApiIntroModels';
import { type AiApiPayWith, heroCopy, minimumNotice } from './aiApiPage';
import { AI_API_ICON_STROKE } from './AiApiPrimitives';

import type { AiApiModel, AiApiModelList } from '@/lib/types/ai-api';

const FOOTER_BACKGROUND = '#0F0F10';

export const AiApiIntroFooter = ({ label, onPress }: { label: string; onPress: () => void }) => {
  const { bottom } = useSafeAreaInsets();
  // PageLayout already applies the bottom safe area. Match the tier footer's
  // minimum spacing on devices without a bottom inset.
  const paddingBottom = Math.max(19 - bottom, 0) + 5;

  return (
    <View className="relative shrink-0 bg-background" style={{ paddingBottom }}>
      <LinearGradient
        colors={[`${FOOTER_BACKGROUND}00`, FOOTER_BACKGROUND]}
        pointerEvents="none"
        style={{ position: 'absolute', top: -32, left: 0, right: 0, height: 32 }}
      />
      <View className="mx-auto w-full max-w-lg px-4 pt-3">
        <Button
          variant="brand"
          size="sm"
          onPress={onPress}
          className="h-[52px] flex-row gap-2 rounded-full"
          accessibilityLabel={label}
        >
          <KeyRound size={18} color="black" strokeWidth={AI_API_ICON_STROKE} />
          <Text className="text-[16px] font-bold text-black">{label}</Text>
        </Button>
      </View>
    </View>
  );
};

/** The hero's green glow, centred over the icon. */
const HeroGlow = () => {
  const id = `ai-api-hero-${useId().replace(/:/g, '')}`;
  return (
    <Svg
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      style={{ position: 'absolute', top: 0, left: 0 }}
      pointerEvents="none"
    >
      <Defs>
        <RadialGradient id={id} cx="50%" cy="15%" rx="50%" ry="36%">
          <Stop offset="0" stopColor="#94F280" stopOpacity={0.22} />
          <Stop offset="1" stopColor="#94F280" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
};

/**
 * What the AI API is, before the user has a key — and again from the
 * dashboard's "How it works", where the button goes on to a new key.
 */
const AiApiIntro = ({
  cashbackMonthlyCapUsd,
  settlementDays,
  models,
  modelList,
  walletMinimumUsd = 1,
  freeRequestsPerDay,
  maxConcurrentRequestsPerKey,
  billingTokens,
  pay = 'wallet',
  standalone = false,
  keyFirst = false,
  crypto = false,
  loadingModels = false,
  onOpenSetup,
}: {
  /** The user's tier's monthly AI cashback cap, USD. 0 means no cap. */
  cashbackMonthlyCapUsd: number;
  settlementDays: number;
  /** The models a key can call, most used first. */
  models: AiApiModel[];
  /** How the Models card lays them out, from the admin dashboard; missing on an older backend. */
  modelList?: AiApiModelList;
  walletMinimumUsd?: number;
  freeRequestsPerDay?: number;
  /** Requests one key can have running at once; missing on an older backend. */
  maxConcurrentRequestsPerKey?: number;
  billingTokens: string[];
  /** What usage is paid with. */
  pay?: AiApiPayWith;
  /** Sold with no Solid account: an email and a card. */
  standalone?: boolean;
  /** Standalone, with the key made before anything is paid. */
  keyFirst?: boolean;
  /** Whether a key-first balance can be topped up with more than a card. */
  crypto?: boolean;
  /** The models are still loading: the rest of the page doesn't wait for them. */
  loadingModels?: boolean;
  onOpenSetup: () => void;
}) => {
  // Cashback is still earned, but this page shows the price the Wallet is
  // charged: nothing here applies or mentions it.
  const copy = heroCopy({ models });

  return (
    <View className="w-full gap-5 px-4 web:[font-synthesis:none]">
      <View className="overflow-hidden rounded-3xl bg-card pb-7">
        <HeroGlow />
        <AiApiHeroOrbit />
        <View className="items-center px-6 pb-[7px] pt-0.5">
          <Text
            accessibilityRole="header"
            className="text-center text-[30px] font-semibold leading-[34px] tracking-[-0.6px] text-white"
          >
            {copy.headline}
          </Text>
          <Text className="mt-3 text-center text-[15px] leading-[21px] text-white/65">
            {copy.description}
          </Text>
          <Text className="mt-3 text-center text-[14px] font-medium leading-[19px] text-brand">
            {copy.cap}
          </Text>
          {walletMinimumUsd > 0 ? (
            <Text className="mt-2 text-center text-[13px] text-white/60">
              {keyFirst
                ? 'No password and no card. All you need is your email.'
                : minimumNotice(walletMinimumUsd, billingTokens, pay)}
            </Text>
          ) : null}
        </View>
      </View>

      {loadingModels ? (
        <Skeleton className="h-[480px] w-full rounded-3xl bg-card" />
      ) : (
        <AiApiIntroModels
          models={models}
          modelList={modelList}
          freeRequestsPerDay={freeRequestsPerDay}
          cashbackRate={0}
          isCapped={cashbackMonthlyCapUsd > 0}
        />
      )}
      <AiApiIntroSteps
        cashbackRate={0}
        pay={pay}
        standalone={standalone}
        keyFirst={keyFirst}
        onOpenSetup={onOpenSetup}
      />
      <AiApiIntroFaq
        networkPricing={models.some(m => m.networkPricing)}
        cashbackRate={0}
        hideCashback
        pay={pay}
        standalone={standalone}
        keyFirst={keyFirst}
        crypto={crypto}
        cashbackMonthlyCapUsd={cashbackMonthlyCapUsd}
        settlementDays={settlementDays}
        billingTokens={billingTokens}
        freeRequestsPerDay={freeRequestsPerDay}
        maxConcurrentRequestsPerKey={maxConcurrentRequestsPerKey}
        onOpenSetup={onOpenSetup}
      />
    </View>
  );
};

export default AiApiIntro;
