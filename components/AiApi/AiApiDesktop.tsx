import { type ReactNode, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';

import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { type AssetPath, getAsset } from '@/lib/assets';
import { cn } from '@/lib/utils';

import { formatAiApiRate, formatAiApiTierCaps } from './aiApiFormat';
import AiApiHeroOrbit from './AiApiHeroOrbit';
import { AiApiIntroFaq } from './AiApiIntroDetails';
import {
  type AiApiOffer,
  benchmarkPair,
  billingAsset,
  catalogForPage,
  chargedPair,
  formatAiApiAmount,
  heroCopy,
  minimumNotice,
  modelsWithSavings,
  pricePair,
  priceReference,
  referenceLabel,
  tokenPair,
  tokenPrice,
} from './aiApiPage';
import AiApiPriceTable, { ModelLabel, Saving } from './AiApiPriceTable';
import { useAntseedPopularModels } from './useAntseedPopularModels';

import type { AiApiModel } from '@/lib/types/ai-api';

const SITE = 'https://www.solid.xyz';
const SUPPORT = 'https://support.solid.xyz/';
const LEGAL = SUPPORT + 'en/articles/13184959-legal-privacy-policy-terms-conditions';
const footerLinks = {
  Home: SITE,
  'Solid Card': SITE + '/card',
  Blog: SITE + '/blog',
  Support: SUPPORT,
  Terms: LEGAL + '#h_5cf45398ce',
  Privacy: LEGAL + '#h_f15ccb2794',
};
const title =
  'text-[34px] xl:text-[40px] leading-[48px] tracking-[-0.8px] font-semibold text-[#faf6f0]';
const description = 'text-[17px] leading-6 text-white/60';
type IconName =
  | 'key'
  | 'arrow-right'
  | 'arrow-down'
  | 'check'
  | 'lightning'
  | 'support'
  | 'wallet'
  | 'account'
  | 'terminal';
const Icon = ({ name, size = 18 }: { name: IconName; size?: number }) => (
  <Image
    source={getAsset(`images/ai-api/page/${name}.svg` as AssetPath)}
    style={{ width: size, height: size }}
    contentFit="contain"
  />
);

function Action({
  label,
  onPress,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  compact?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className={cn(
        'flex-row items-center justify-center gap-2 rounded-full bg-brand active:opacity-70 web:hover:opacity-90',
        compact ? 'h-10 px-5' : 'h-[58px] px-7',
      )}
    >
      {compact ? <Icon name="key" /> : null}
      <Text className={cn('font-semibold text-black', compact ? 'text-[15px]' : 'text-[17px]')}>
        {label}
      </Text>
      {!compact ? <Icon name="arrow-right" /> : null}
    </Pressable>
  );
}

function Receipt({ model, rate }: { model: AiApiModel; rate: number }) {
  const billed = pricePair(model);
  const reference = priceReference(model);
  const list = reference?.output != null ? reference.input + reference.output : null;
  const row = (label: string, value: string) => (
    <View className="flex-row items-center justify-between border-t border-white/[0.07] py-4">
      <Text className="text-[16px] text-white/65">{label}</Text>
      <Text className="text-[17px] font-medium text-white">{value}</Text>
    </View>
  );
  return (
    <View className="w-full rounded-[32px] bg-card p-7">
      <View className="flex-row pb-5">
        <ModelLabel model={model} caption="1M tokens in + 1M tokens out" large />
      </View>
      {reference && list != null
        ? row(referenceLabel(model) ?? reference.source, tokenPrice(list))
        : null}
      {row('Solid charge', tokenPrice(billed))}
      {list != null && list > billed * (1 - rate)
        ? row('Savings' + (rate ? ' after cashback' : ''), tokenPrice(list - billed * (1 - rate)))
        : null}
      {rate > 0 ? (
        <View className="flex-row items-center justify-between rounded-2xl bg-brand/10 p-4">
          <Text className="font-medium text-brand">{formatAiApiRate(rate)} cashback later</Text>
          <Text className="text-[24px] font-semibold text-brand">+{tokenPrice(billed * rate)}</Text>
        </View>
      ) : null}
    </View>
  );
}

type Section = 'models' | 'steps' | 'questions' | 'top';
type Props = {
  offer: AiApiOffer;
  billingTokens?: string[];
  onCreate?: () => void;
  onSetup: () => void;
  onLogin?: () => void;
  username?: string;
  dashboard?: ReactNode;
  capReached?: boolean;
  onShowIntro?: () => void;
  onReturn?: () => void;
};

/** Full-width web layout shared by visitors and the signed-in Rewards route. */
export default function AiApiDesktop({
  offer,
  billingTokens = ['USDC'],
  onCreate,
  onSetup,
  onLogin,
  username,
  dashboard,
  capReached,
  onShowIntro,
  onReturn,
}: Props) {
  const {
    cashbackRate: tierRate,
    cashbackSettlementDays: days,
    freeRequestsPerDay: limit,
    walletMinimumUsd: minimum = 1,
  } = offer;
  const models = useAntseedPopularModels(offer.models);
  const rate = capReached ? 0 : tierRate;
  const { example, free } = catalogForPage(models);
  // The comparison cards only show models that save against their reference.
  const { popular } = catalogForPage(modelsWithSavings(models, rate));
  const copy = heroCopy({ ...offer, cashbackRate: rate });
  const percent = formatAiApiRate(rate);
  const tiers = offer.cashbackTiers ?? [];
  const caps = formatAiApiTierCaps(tiers.filter(tier => tier.rate === rate));
  const scroll = useRef<ScrollView>(null);
  const offsets = useRef<Partial<Record<Section, number>>>({ top: 0 });
  const [pending, setPending] = useState<Section | null>(null);
  const jump = (section: Section) => {
    if (dashboard && (section === 'steps' || section === 'questions')) {
      setPending(section);
      onShowIntro?.();
      return;
    }
    scroll.current?.scrollTo({
      y: Math.max(0, (offsets.current[section] ?? 0) - 24),
      animated: true,
    });
  };
  const anchor = (section: Section, content: ReactNode) => (
    <View
      onLayout={e => {
        offsets.current[section] = e.nativeEvent.layout.y;
        if (pending === section) {
          setPending(null);
          jump(section);
        }
      }}
    >
      {content}
    </View>
  );
  const cta = onCreate ? <Action label="Get your API key" onPress={onCreate} /> : null;
  const nav = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="link" onPress={onPress} hitSlop={6}>
      <Text className="text-[16px] font-medium text-[#faf6f0cc] web:hover:text-white">{label}</Text>
    </Pressable>
  );
  const steps = [
    ['account', 'Create your account', 'Sign up with your email. It takes about a minute.'],
    [
      'wallet',
      `Fund your Wallet with ${billingAsset(billingTokens)}`,
      minimum
        ? `All models require a ${formatAiApiAmount(minimum)} balance. Only paid models use these funds.`
        : 'Only paid models use these funds.',
    ],
    [
      'terminal',
      'Paste the key into your agent',
      'Copy the setup lines into Claude Code, Codex or your own agent. We’ll show you when the first request arrives.',
    ],
  ] as const;
  return (
    <ScrollView
      ref={scroll}
      className="flex-1 bg-[#111]"
      contentContainerClassName="items-center px-8"
    >
      <View className="w-full max-w-[1200px] web:[font-synthesis:none]">
        <View className="h-[88px] flex-row items-center justify-between">
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Solid home"
            onPress={() => (onLogin ? Linking.openURL(SITE) : router.push(path.HOME))}
            className="flex-row gap-[8.5px]"
          >
            <Image
              source={getAsset('images/ai-api/page/solid-mark.svg')}
              style={{ width: 24, height: 27.5, marginTop: 3.5 }}
            />
            <Image
              source={getAsset('images/ai-api/page/solid-word.svg')}
              style={{ width: 72.5, height: 28.5 }}
            />
          </Pressable>
          <View className="flex-row gap-6 lg:gap-9">
            {nav('Models', () => jump('models'))}
            {nav('How it works', () => jump('steps'))}
            {nav('Questions', () => jump('questions'))}
          </View>
          <View className="flex-row items-center gap-5">
            {onLogin ? nav('Log in', onLogin) : null}
            {onReturn ? nav('My usage', onReturn) : null}
            {onLogin && onCreate ? <Action label="Get API key" onPress={onCreate} compact /> : null}
            {!onLogin ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to Wallet"
                className="flex-row items-center gap-2 rounded-full bg-white/[0.08] p-1.5 pr-3"
                onPress={() => router.push(path.HOME)}
              >
                <Text className="h-8 w-8 rounded-full bg-brand text-center font-semibold leading-8 text-black">
                  {(username || 'W')[0].toUpperCase()}
                </Text>
                <Text className="max-w-[110px] text-[14px] text-white" numberOfLines={1}>
                  {username || 'Wallet'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        {dashboard ? (
          <View className="pb-[112px] pt-12">{dashboard}</View>
        ) : (
          <>
            <View className="flex-row items-center gap-8 pb-9 pt-[60px] xl:gap-12">
              <View className="flex-1 items-start gap-6 xl:w-[560px] xl:flex-none">
                <Text
                  accessibilityRole="header"
                  className="text-[42px] font-semibold leading-[48px] tracking-[-1.5px] text-[#faf6f0] lg:text-[50px] lg:leading-[56px] xl:text-[60px] xl:leading-[64px]"
                >
                  {copy.headline}
                </Text>
                <Text className="text-[20px] leading-[30px] text-[#faf6f0ad]">
                  {copy.description}
                </Text>
                <View className="flex-row flex-wrap items-center gap-6">
                  {cta}
                  <Pressable
                    accessibilityRole="link"
                    onPress={() => jump('models')}
                    className="flex-row items-center gap-1.5"
                  >
                    <Text className="text-[16px] font-medium text-white">See all prices</Text>
                    <Icon name="arrow-down" size={16} />
                  </Pressable>
                </View>
                <View className="gap-1.5">
                  <Text className="text-[15px] font-medium leading-[22px] text-white/80">
                    {copy.cap}
                  </Text>
                  <Text className="text-[15px] leading-[22px] text-white/55">
                    {minimum ? minimumNotice(minimum, billingTokens) : 'Ready in about a minute.'}
                  </Text>
                </View>
              </View>
              <View className="flex-1">
                <AiApiHeroOrbit maxScale={1.3} />
              </View>
            </View>
            {popular.length ? (
              <View className="gap-8 pb-[120px]">
                <View className="gap-2.5">
                  <View className="flex-row items-center justify-between">
                    <Text accessibilityRole="header" className={title}>
                      Solid vs OpenRouter and Venice
                    </Text>
                    <Pressable
                      accessibilityRole="link"
                      onPress={() => Linking.openURL('https://antseedstats.com/network')}
                    >
                      <Text className="text-[16px] text-white/60 web:hover:text-white">
                        Powered by AntSeed
                      </Text>
                    </Pressable>
                  </View>
                  <Text className={description}>
                    {rate
                      ? 'Solid prices include ' +
                        percent +
                        (offer.cashbackMonthlyCapUsd > 0
                          ? ' cashback up to your cap. '
                          : ' cashback. ')
                      : ''}
                    {rate
                      ? 'Savings compare input prices after cashback.'
                      : 'Savings compare input prices.'}
                  </Text>
                </View>
                <View className="flex-row flex-wrap gap-5">
                  {popular.map(model => (
                    <View
                      key={model.id}
                      className="min-w-[230px] grow basis-[40%] gap-4 rounded-3xl bg-card p-5 xl:basis-0 xl:p-6"
                    >
                      <View className="flex-row">
                        <ModelLabel model={model} large />
                      </View>
                      <View className="flex-row flex-wrap justify-between gap-1">
                        <Text className="text-[13px] text-white/60">
                          {referenceLabel(model) ?? 'Reference price'}
                        </Text>
                        <Text className="text-[13px] font-medium text-white">
                          {benchmarkPair(model, true)}
                        </Text>
                      </View>
                      <View className="flex-row flex-wrap items-center justify-between gap-1 rounded-xl bg-brand/10 p-3">
                        <View className="gap-0.5">
                          <Text className="text-[12px] text-brand">
                            {rate ? 'Solid after ' + percent + ' back' : 'Solid'}
                          </Text>
                          <Text className="text-[14px] font-semibold text-brand">
                            {tokenPair(model, rate)}
                          </Text>
                          {rate > 0 ? (
                            <Text className="text-[12px] text-white/65">
                              Charged {chargedPair(model)}
                            </Text>
                          ) : null}
                        </View>
                        <Saving model={model} rate={rate} />
                      </View>
                    </View>
                  ))}
                </View>
                <View className="flex-row items-center justify-between gap-5 rounded-3xl bg-brand/10 p-4 pl-8">
                  <Text className="flex-1 text-[20px] font-medium text-brand">
                    {rate
                      ? percent + ' cashback arrives in USD Yield after ' + days + ' days.'
                      : 'Pay only for what you use.'}
                  </Text>
                  {cta}
                </View>
              </View>
            ) : null}
          </>
        )}
        {anchor(
          'models',
          <AiApiPriceTable
            models={models}
            rate={capReached ? 0 : rate}
            capReached={capReached}
            capped={offer.cashbackMonthlyCapUsd > 0}
            freeRequestsPerDay={limit}
          />,
        )}
        {!dashboard ? (
          <>
            {anchor(
              'steps',
              <View className="gap-8 pt-[120px]">
                <View className="gap-2.5">
                  <Text accessibilityRole="header" className={title}>
                    Three steps to your first request
                  </Text>
                  <Text className={description}>About a minute, start to finish.</Text>
                </View>
                <View className="flex-row gap-5">
                  {steps.map(([icon, heading, body], i) => (
                    <View key={icon} className="flex-1 gap-3 rounded-3xl bg-card p-6">
                      <View className="mb-1 flex-row items-center justify-between">
                        <View className="h-12 w-12 items-center justify-center rounded-full bg-brand/[0.14]">
                          <Icon name={icon} size={22} />
                        </View>
                        <Text className="text-[15px] text-white/55">Step {i + 1}</Text>
                      </View>
                      <Text className="text-[20px] font-semibold text-white">{heading}</Text>
                      <Text className="text-[16px] leading-[23px] text-white/60">{body}</Text>
                    </View>
                  ))}
                </View>
              </View>,
            )}
            {example ? (
              <View className="flex-row items-center gap-10 pt-[120px] xl:gap-16">
                <View className="flex-1 gap-6">
                  <Text accessibilityRole="header" className={title}>
                    {rate ? 'Get ' + percent + ' cashback' : 'Pay as you go'}
                  </Text>
                  {[
                    'Paid models are charged to your Solid Wallet a few dollars at a time.',
                    rate
                      ? `${percent} of each eligible charge comes back ${days} days later.`
                      : null,
                    caps ? caps[0].toUpperCase() + caps.slice(1) + '.' : null,
                    'No subscription. Set a monthly limit on each key.',
                  ].map(line =>
                    line ? (
                      <View key={line} className="flex-row items-start gap-3">
                        <View className="h-6 w-6 items-center justify-center rounded-full bg-brand/10">
                          <Icon name="check" size={14} />
                        </View>
                        <Text className="flex-1 text-[17px] leading-6 text-white/80">{line}</Text>
                      </View>
                    ) : null,
                  )}
                </View>
                <View className="w-[44%] max-w-[520px]">
                  <Receipt model={example} rate={rate} />
                </View>
              </View>
            ) : null}
            {anchor(
              'questions',
              <View className="flex-row items-start gap-10 pt-[120px] xl:gap-16">
                <View className="w-1/3 gap-4">
                  <Text accessibilityRole="header" className={title}>
                    Questions
                  </Text>
                  <Text className={description}>
                    Setup guides for Claude Code, Codex and OpenClaw are one tap away once you have
                    your key.
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    className="flex-row items-center gap-2"
                    onPress={() => (onLogin ? Linking.openURL(SUPPORT) : router.push(path.SUPPORT))}
                  >
                    <Text className="text-[16px] font-medium text-brand">Talk to support</Text>
                    <Icon name="support" size={16} />
                  </Pressable>
                </View>
                <View className="flex-1">
                  <AiApiIntroFaq
                    desktop
                    networkPricing={models.some(m => m.networkPricing)}
                    cashbackRate={rate}
                    cashbackMonthlyCapUsd={offer.cashbackMonthlyCapUsd}
                    settlementDays={days}
                    billingTokens={billingTokens}
                    freeRequestsPerDay={limit}
                    maxConcurrentRequestsPerKey={offer.maxConcurrentRequestsPerKey}
                    onOpenSetup={onSetup}
                  />
                </View>
              </View>,
            )}
            <View className="mt-[120px] items-center gap-6 rounded-[32px] bg-card px-12 py-[88px]">
              <Text className="text-center text-[52px] font-semibold tracking-[-1.2px] text-[#faf6f0]">
                Spend less on AI with Solid.
              </Text>
              <Text className={description}>
                {free.length} free models.{' '}
                {rate
                  ? percent +
                    ' back on paid usage' +
                    (offer.cashbackMonthlyCapUsd > 0 ? ' up to your monthly cap.' : '.')
                  : 'No subscription.'}
              </Text>
              {cta}
            </View>
          </>
        ) : null}
        <View className="mt-24 flex-row flex-wrap items-center justify-between gap-6 border-t border-white/[0.08] pb-10 pt-8">
          <View className="flex-row gap-7">
            {Object.entries(footerLinks).map(([label, url]) => (
              <Pressable key={label} accessibilityRole="link" onPress={() => Linking.openURL(url)}>
                <Text className="text-[14px] text-white/60">{label}</Text>
              </Pressable>
            ))}
          </View>
          <Text className="text-[14px] text-white/50">
            {dashboard ? 'Powered by AntSeed · ' : ''}Solid is not a bank.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
