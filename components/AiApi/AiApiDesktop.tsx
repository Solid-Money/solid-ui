import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';

import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { type AssetPath, getAsset } from '@/lib/assets';
import { cn } from '@/lib/utils';

import AiApiHeroOrbit from './AiApiHeroOrbit';
import { AiApiIntroFaq } from './AiApiIntroDetails';
import { ANTSEED_DOCS_URL } from './aiApiLinks';
import {
  type AiApiOffer,
  type AiApiPayWith,
  billingAsset,
  catalogForPage,
  formatAiApiAmount,
  heroCopy,
  minimumNotice,
  modelHasSaving,
  pricePair,
  priceReference,
  referenceLabel,
  savingsLabel,
  tokenPrice,
} from './aiApiPage';
import AiApiPriceTable, { ModelLabel } from './AiApiPriceTable';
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

function Receipt({ model }: { model: AiApiModel }) {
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
      {list != null && list > billed ? row('You save', tokenPrice(list - billed)) : null}
      <View className="flex-row items-center justify-between rounded-2xl bg-brand/10 p-4">
        <Text className="font-medium text-brand">You pay on Solid</Text>
        <Text className="text-[24px] font-semibold text-brand">{tokenPrice(billed)}</Text>
      </View>
    </View>
  );
}

export type AiApiSection = 'models' | 'steps' | 'questions' | 'top';
type Section = AiApiSection;
type Props = {
  offer: AiApiOffer;
  billingTokens?: string[];
  onCreate?: () => void;
  onSetup: () => void;
  onLogin?: () => void;
  /** Sold with no Solid account: an email and a card. `onLogin` then manages a key. */
  standalone?: boolean;
  /** Standalone, with the key made before anything is paid. */
  keyFirst?: boolean;
  /** Whether a key-first balance can be topped up with more than a card. */
  crypto?: boolean;
  /** Replaces what `onLogin` is called in the header. */
  loginLabel?: string;
  username?: string;
  dashboard?: ReactNode;
  capReached?: boolean;
  /** What usage is paid with. */
  pay?: AiApiPayWith;
  /** Shown above the page, whichever part of it is open. */
  notice?: ReactNode;
  /** Given the section asked for, for a page that shows the intro elsewhere. */
  onShowIntro?: (section: AiApiSection) => void;
  /** The models are still loading: the rest of the page doesn't wait for them. */
  loadingModels?: boolean;
  /** The section to open at. */
  initialSection?: AiApiSection;
  onReturn?: () => void;
};

/** Full-width web layout shared by visitors and the signed-in Rewards route. */
export default function AiApiDesktop({
  offer,
  billingTokens = ['USDC'],
  onCreate,
  onSetup,
  onLogin,
  standalone = false,
  keyFirst = false,
  crypto = false,
  loginLabel,
  username,
  dashboard,
  pay = 'wallet',
  notice,
  onShowIntro,
  loadingModels = false,
  initialSection,
  onReturn,
}: Props) {
  const { freeRequestsPerDay: limit, walletMinimumUsd: minimum = 1 } = offer;
  const models = useAntseedPopularModels(offer.models);
  // Cashback is still earned, but this page shows the price the Wallet is
  // charged: every price and saving here is before cashback.
  const { example } = catalogForPage(models);
  // The comparison cards only show models that save against their reference.
  const { popular } = catalogForPage(models.filter(model => modelHasSaving(model, 0)));
  const copy = heroCopy(offer);
  const network = models.some(m => m.networkPricing);
  const scroll = useRef<ScrollView>(null);
  const offsets = useRef<Partial<Record<Section, number>>>({ top: 0 });
  const nodes = useRef<Partial<Record<Section, View | null>>>({});
  const [pending, setPending] = useState<Section | null>(initialSection ?? null);
  /** Where it is now: `onLayout` only tells when its size changes, not when it is moved. */
  const topOf = (section: Section) =>
    (nodes.current[section] as unknown as HTMLElement | null | undefined)?.offsetTop ??
    offsets.current[section] ??
    0;
  useEffect(() => {
    if (!pending || loadingModels || !nodes.current[pending]) return;
    const frame = requestAnimationFrame(() => {
      setPending(null);
      scroll.current?.scrollTo({ y: Math.max(0, topOf(pending) - 24), animated: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pending, loadingModels]);
  const jump = (section: Section) => {
    if (dashboard && (section === 'steps' || section === 'questions')) {
      setPending(section);
      onShowIntro?.(section);
      return;
    }
    // While the models load, go now and again once they have moved it.
    setPending(loadingModels ? section : null);
    scroll.current?.scrollTo({
      y: Math.max(0, topOf(section) - 24),
      animated: true,
    });
  };
  const anchor = (section: Section, content: ReactNode) => (
    <View
      ref={node => {
        nodes.current[section] = node;
      }}
      onLayout={e => {
        offsets.current[section] = e.nativeEvent.layout.y;
        // Once the models are in, as they move everything below them.
        if (pending === section && !loadingModels) {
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
  const steps: readonly (readonly [IconName, string, string])[] = [
    keyFirst
      ? ['key', 'Get your key', 'Enter your email and open the link we send. No password, no card.']
      : standalone
        ? [
            'account',
            'Enter your email',
            'No account to set up. Your email is how you recover your key.',
          ]
        : ['account', 'Create your account', 'Sign up with your email. It takes about a minute.'],
    [
      'wallet',
      keyFirst
        ? 'Top up'
        : pay === 'card'
          ? 'Buy credits by card'
          : `Fund your Wallet with ${billingAsset(billingTokens)}`,
      keyFirst
        ? `${crypto ? 'Card, crypto or your Solid balance' : 'Pay by card'}. From $10, with free models included.`
        : minimum
          ? `All models require a ${formatAiApiAmount(minimum)} balance. Only paid models use ${
              pay === 'wallet' ? 'these funds' : 'it'
            }.`
          : 'Only paid models use these funds.',
    ],
    [
      'terminal',
      'Paste the key into your agent',
      standalone
        ? 'Copy the setup lines into Claude Code, Codex or your own agent.'
        : 'Copy the setup lines into Claude Code, Codex or your own agent. We’ll show you when the first request arrives.',
    ],
  ];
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
            {onLogin
              ? nav(loginLabel ?? (standalone ? 'Manage your key' : 'Log in'), onLogin)
              : null}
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
        {notice ? <View className="mx-auto w-full max-w-[640px] pt-6">{notice}</View> : null}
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
                <Text
                  className={cn(
                    'text-[20px] leading-[30px] text-[#faf6f0ad]',
                    // The room its loaded text takes, so the button under it stays put.
                    loadingModels && 'min-h-[90px]',
                  )}
                >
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
                    {keyFirst
                      ? 'No password and no card. All you need is your email.'
                      : minimum
                        ? minimumNotice(minimum, billingTokens, pay)
                        : 'Ready in about a minute.'}
                  </Text>
                </View>
              </View>
              <View className="flex-1">
                <AiApiHeroOrbit maxScale={1.3} />
              </View>
            </View>
            {loadingModels ? (
              <View className="flex-row flex-wrap gap-5 pb-[120px]">
                {[0, 1, 2, 3].map(card => (
                  <Skeleton
                    key={card}
                    className="h-[210px] min-w-[230px] grow basis-[40%] rounded-3xl bg-card xl:basis-0"
                  />
                ))}
              </View>
            ) : null}
            {popular.length ? (
              <View className="gap-8 pb-[120px]">
                <View className="gap-2.5">
                  <Text accessibilityRole="header" className={title}>
                    Compare savings on paid models
                  </Text>
                  <View className="flex-row flex-wrap items-center justify-between gap-3">
                    <Text className={description}>Savings compare input prices per 1M tokens.</Text>
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel="Powered by AntSeed. Learn more"
                      onPress={() => void Linking.openURL(ANTSEED_DOCS_URL).catch(() => undefined)}
                      className="flex-row items-center gap-2"
                    >
                      <Image
                        source={getAsset('images/ai-api/antseed-ant.svg')}
                        style={{ width: 24, height: 24 }}
                        contentFit="contain"
                      />
                      <Text className="text-[16px] text-white/60">Powered by AntSeed</Text>
                      <Text className="text-[16px] text-white/60">·</Text>
                      <Text className="text-[16px] font-semibold text-brand web:hover:underline">
                        Learn more →
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <View className="flex-row flex-wrap gap-5">
                  {popular.map(model => {
                    const saving = savingsLabel(model, 0);
                    const source = priceReference(model)?.source ?? 'the reference price';
                    return (
                      <View
                        key={model.id}
                        className="min-w-[230px] grow basis-[40%] gap-4 rounded-3xl bg-card p-5 xl:basis-0 xl:p-6"
                      >
                        <View className="flex-row">
                          <ModelLabel model={model} large />
                        </View>
                        <View
                          accessibilityLabel={`${saving.replace('−', '')} cheaper than ${source}`}
                          className="gap-0.5 rounded-xl bg-brand/10 px-4 pb-4 pt-3.5"
                        >
                          <Text className="text-[44px] font-semibold leading-[50px] tracking-[-0.9px] text-brand">
                            {saving === '<1% less' ? '<1%' : saving}
                          </Text>
                          <Text className="text-[15px] text-white/70">cheaper than {source}</Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
                <View className="flex-row items-center justify-between gap-5 rounded-3xl bg-brand/10 p-4 pl-8">
                  <Text className="flex-1 text-[20px] font-medium text-brand">
                    No subscription. Pay only for what you use.
                  </Text>
                  {cta}
                </View>
              </View>
            ) : null}
          </>
        )}
        {anchor(
          'models',
          loadingModels ? (
            <Skeleton className="h-[760px] w-full rounded-3xl bg-card" />
          ) : (
            <AiApiPriceTable
              models={models}
              capped={offer.cashbackMonthlyCapUsd > 0}
              freeRequestsPerDay={limit}
            />
          ),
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
                    Pay as you go.
                  </Text>
                  {[
                    {
                      wallet:
                        'Paid models are charged to your Solid Wallet a few dollars at a time.',
                      card: 'Paid models are charged to your credits.',
                    }[pay],
                    network
                      ? 'Each model comes from the lowest-priced reliable seller. No markup.'
                      : null,
                    standalone
                      ? 'No subscription. You never spend more than the credits you buy.'
                      : 'No subscription. Set a monthly limit on each key.',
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
                  <Receipt model={example} />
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
                    networkPricing={network}
                    cashbackRate={0}
                    hideCashback
                    pay={pay}
                    standalone={standalone}
                    keyFirst={keyFirst}
                    crypto={crypto}
                    cashbackMonthlyCapUsd={offer.cashbackMonthlyCapUsd}
                    settlementDays={offer.cashbackSettlementDays}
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
              <Text className={description}>Pay for what you use. No subscription.</Text>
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
            Powered by AntSeed · Solid is not a bank.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
