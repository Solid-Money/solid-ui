import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { ArrowUpRight, Check } from 'lucide-react-native';

import { Text } from '@/components/ui/text';
import { getAsset } from '@/lib/assets';
import { cn } from '@/lib/utils';

import { formatAiApiBillingFunds, formatAiApiLimit, formatAiApiRate } from './aiApiFormat';
import AiApiIntroDisclosure from './AiApiIntroDisclosure';
import { ANTSEED_DOCS_URL } from './aiApiLinks';
import { type AiApiPayWith, billingAsset, usageLimitsCopy } from './aiApiPage';
import { AI_API_BRAND, AI_API_ICON_STROKE, AiApiIntroChevron } from './AiApiPrimitives';

const ANTSEED_POINTS = [
  'One API key for all available models',
  'We don’t store your prompts or answers',
  'Only usage is kept, for billing',
];

const IntroLink = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable
    accessibilityRole="link"
    onPress={onPress}
    hitSlop={4}
    className="flex-row items-center gap-1.5 self-start active:opacity-70"
  >
    <Text className="text-[14px] font-medium leading-5 text-white">{label}</Text>
    <ArrowUpRight size={14} color="white" strokeWidth={AI_API_ICON_STROKE} />
  </Pressable>
);

const SetupLink = ({ onPress }: { onPress: () => void }) => (
  <IntroLink label="See setup guides" onPress={onPress} />
);

const AntSeedRow = ({ standalone }: { standalone: boolean }) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <View className="gap-3.5 border-t border-white/[0.07] pt-[18px]">
      <Pressable
        accessibilityRole="button"
        aria-expanded={expanded}
        onPress={() => setExpanded(!expanded)}
        className="flex-row items-center gap-3 active:opacity-70"
      >
        <View className="h-10 w-10 items-center justify-center rounded-full bg-brand/[0.12]">
          <Image
            source={getAsset('images/ai-api/antseed-ant.svg')}
            style={{ width: 36, height: 36 }}
            contentFit="contain"
          />
        </View>
        <View className="flex-1 gap-px">
          <Text className="text-[16px] font-semibold leading-5 text-white">Powered by AntSeed</Text>
          <Text className="text-[13px] leading-[17px] text-white/50">
            An open market for AI models
          </Text>
        </View>
        <AiApiIntroChevron expanded={expanded} />
      </Pressable>
      {expanded ? (
        <>
          <Text className="text-[14px] leading-5 text-white/70">
            AntSeed connects your agent to providers that run each model. The price list shows what
            Solid charges{standalone ? '' : ' before cashback'}.
          </Text>
          <View className="gap-2.5">
            {ANTSEED_POINTS.map(point => (
              <View key={point} className="flex-row items-center gap-2.5">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-brand/[0.12]">
                  <Check size={14} color={AI_API_BRAND} strokeWidth={2.5} />
                </View>
                <Text className="flex-1 text-[14px] leading-5 text-white/85">{point}</Text>
              </View>
            ))}
          </View>
          <IntroLink
            label="Learn about AntSeed"
            onPress={() => void Linking.openURL(ANTSEED_DOCS_URL).catch(() => undefined)}
          />
        </>
      ) : null}
    </View>
  );
};

/** Where usage is taken from, to end a sentence with. */
const PAID_FROM: Record<AiApiPayWith, string> = {
  wallet: 'your Wallet',
  card: 'your credits',
};

export const AiApiIntroSteps = ({
  cashbackRate,
  pay = 'wallet',
  standalone = false,
  keyFirst = false,
  onOpenSetup,
}: {
  cashbackRate: number;
  pay?: AiApiPayWith;
  /** Sold with no Solid account, where there is no cashback to mention. */
  standalone?: boolean;
  /** Standalone, with the key made before anything is paid. */
  keyFirst?: boolean;
  onOpenSetup: () => void;
}) => {
  const rate = formatAiApiRate(cashbackRate);
  const steps = [
    {
      title: 'Get your API key',
      body: keyFirst
        ? 'Enter your email and open the link we send. No password and no card.'
        : 'One key for every model. Takes a few seconds.',
    },
    {
      title: 'Plug it into your agent',
      body: 'Paste it into Claude Code, Codex, OpenClaw or your own agent. We show you how.',
      hasSetupLink: true,
    },
    {
      title: keyFirst ? 'Top up' : cashbackRate ? `Get ${rate} back` : 'Pay as you go',
      body: keyFirst
        ? 'Pick an amount and pay. Your key works as soon as the payment lands.'
        : !cashbackRate
          ? `Paid usage comes from ${PAID_FROM[pay]}.`
          : `What your agents use is paid from your Wallet. ${
              cashbackRate === 0.5 ? 'Half' : rate
            } of it comes back as cashback up to your monthly cap.`,
    },
  ];

  return (
    <View className="gap-[18px] rounded-twice bg-card px-4 py-[18px]">
      <Text className="text-[16px] font-semibold leading-5 text-white">How it works</Text>
      {steps.map((step, index) => (
        <View key={step.title} className="flex-row items-start gap-3.5">
          <View className="h-7 w-7 items-center justify-center rounded-full bg-[#2A2A2A]">
            <Text className="text-[14px] font-semibold text-white">{index + 1}</Text>
          </View>
          <View className="flex-1 gap-[3px]">
            <Text className="text-[15px] font-semibold leading-[21px] text-white">
              {step.title}
            </Text>
            <Text className="text-[14px] leading-[19px] text-white/60">{step.body}</Text>
            {step.hasSetupLink ? (
              <View className="pt-[3px]">
                <SetupLink onPress={onOpenSetup} />
              </View>
            ) : null}
          </View>
        </View>
      ))}
      <AntSeedRow standalone={standalone} />
    </View>
  );
};

export const AiApiIntroFaq = ({
  desktop = false,
  networkPricing = false,
  cashbackRate,
  cashbackMonthlyCapUsd,
  settlementDays,
  billingTokens,
  freeRequestsPerDay,
  maxConcurrentRequestsPerKey,
  hideCashback = false,
  pay = 'wallet',
  standalone = false,
  keyFirst = false,
  crypto = false,
  onOpenSetup,
}: {
  cashbackRate: number;
  /** Leave the cashback questions out: the landing page doesn't mention cashback. */
  hideCashback?: boolean;
  desktop?: boolean;
  /** Sold with no Solid account, where a key has no limit but its credits. */
  standalone?: boolean;
  /** Standalone, with the key made before anything is paid. */
  keyFirst?: boolean;
  /** Whether a key-first balance can be topped up with more than a card. */
  crypto?: boolean;
  pay?: AiApiPayWith;
  networkPricing?: boolean;
  cashbackMonthlyCapUsd: number;
  settlementDays: number;
  billingTokens: string[];
  /** From the backend; 0 means no daily cap. */
  freeRequestsPerDay?: number;
  /** From the backend; missing on an older one. */
  maxConcurrentRequestsPerKey?: number;
  onOpenSetup: () => void;
}) => {
  const [expanded, setExpanded] = useState<number | null>(0);
  const funds = formatAiApiBillingFunds(billingTokens);
  const walletFunds = billingTokens.length === 1 ? funds : 'funds';
  const limits = usageLimitsCopy({ freeRequestsPerDay, maxConcurrentRequestsPerKey }, !standalone);
  const questions = [
    {
      question: 'How does Solid choose the price?',
      answer: networkPricing
        ? 'We check seller health, trust and recent success, then choose the lowest total for 1M input and 1M output tokens. Free offers come first. If a rate goes up, we switch to another trusted seller at or under the price your key accepted. If there isn’t one, your key stops for that model. Review the new price before creating another key.'
        : 'Solid sources models through AntSeed, a marketplace where providers compete on price. Savings compare your effective price with OpenRouter or Venice.',
    },
    {
      question: 'How do I set it up?',
      answer:
        'Create a key, then paste it and our base URL into your agent. We have step-by-step guides for Claude Code, Codex and OpenClaw.',
      hasSetupLink: true,
    },
    {
      question: 'Which apps does it work with?',
      answer:
        'You can use it with Claude Code, Codex, OpenClaw, Hermes, OpenCode, or your own agent that supports a custom API endpoint.',
    },
    {
      question: 'How do I pay for it?',
      answer: [
        keyFirst
          ? `Top up your balance ${
              crypto ? 'by card, with crypto or from your Solid balance' : 'by card'
            }. Your usage is taken from it.`
          : pay === 'card'
            ? 'With credits you buy by card. Your usage is taken from them.'
            : `Only ${billingAsset(billingTokens)} counts toward your API balance. ETH doesn’t count.`,
        keyFirst
          ? 'Free models need a balance too, but don’t spend it.'
          : 'Free models require the minimum balance but don’t spend it.',
        standalone ? null : 'You can set a monthly limit for each key.',
      ]
        .filter(Boolean)
        .join(' '),
    },
    ...(hideCashback
      ? []
      : [
          {
            question: cashbackRate
              ? `When do I get my ${formatAiApiRate(cashbackRate)} back?`
              : 'When do I get my cashback?',
            answer: `Cashback is credited ${settlementDays} ${settlementDays === 1 ? 'day' : 'days'} after each charge.`,
          },
          {
            question: 'Is there a cap on the cashback?',
            answer:
              cashbackMonthlyCapUsd > 0
                ? `Your tier gets up to ${formatAiApiLimit(cashbackMonthlyCapUsd)} in AI cashback per month.`
                : 'There’s no monthly AI cashback cap on your tier.',
          },
        ]),
    ...(keyFirst
      ? [
          {
            question: 'Do I need a Solid account?',
            answer:
              'No. Enter your email and open the link we send you: that’s your account. If you already use Solid, enter the same email.',
          },
        ]
      : []),
    ...(limits ? [{ question: 'Are there usage limits?', answer: limits }] : []),
    ...(standalone
      ? [
          {
            question: 'What if I lose my key?',
            answer: keyFirst
              ? 'Choose “Log in” and enter your email. The link we send opens your account, with the same key and balance, on any device.'
              : 'Choose “Manage your key” and enter the email you paid with. We’ll send you a link to a new key with your remaining credits.',
          },
        ]
      : []),
    {
      question: 'Do you see my prompts?',
      answer: 'Solid doesn’t store your prompts or answers. We keep usage data for billing.',
    },
    keyFirst
      ? {
          question: 'What if my balance runs out?',
          answer: 'New requests stop until you top up. Your keys then work again right away.',
        }
      : {
          question:
            pay === 'card'
              ? 'What if I run out of credits?'
              : `What if my Wallet runs out of ${walletFunds}?`,
          answer:
            pay === 'card'
              ? 'New requests stop until you have enough credits to cover the charges.'
              : 'New requests stop until your Wallet has enough to cover the charges. Add funds to start using your keys again.',
        },
  ];

  return (
    <View className="gap-1 rounded-twice bg-card px-4 pb-1 pt-[18px]">
      {!desktop ? (
        <Text className="text-[16px] font-semibold leading-5 text-white">Questions</Text>
      ) : null}
      <View className="pt-1">
        {questions.map(({ question, answer, hasSetupLink }, index) => {
          const isOpen = index === expanded;
          return (
            <View
              key={question}
              className={cn('pb-2', index > 0 && 'border-t border-white/[0.07]')}
            >
              <Pressable
                accessibilityRole="button"
                aria-expanded={isOpen}
                onPress={() => setExpanded(current => (current === index ? null : index))}
                hitSlop={{ bottom: 8 }}
                className="flex-row items-center gap-3 pb-1.5 pt-3.5"
              >
                <Text className="flex-1 text-[15px] font-medium leading-[21px] text-white">
                  {question}
                </Text>
                <AiApiIntroChevron expanded={isOpen} />
              </Pressable>
              <AiApiIntroDisclosure expanded={isOpen}>
                <View className="gap-2 pb-1.5 pr-[30px]">
                  <Text className="text-[14px] leading-5 text-white/60">{answer}</Text>
                  {hasSetupLink ? <SetupLink onPress={onOpenSetup} /> : null}
                </View>
              </AiApiIntroDisclosure>
            </View>
          );
        })}
      </View>
    </View>
  );
};
