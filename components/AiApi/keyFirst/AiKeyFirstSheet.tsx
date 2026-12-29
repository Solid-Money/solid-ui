import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { CircleCheck, Wallet } from 'lucide-react-native';

import { formatAiApiLimit, formatAiApiUsd } from '@/components/AiApi/aiApiFormat';
import {
  AI_API_BRAND,
  AI_API_ICON_STROKE,
  AiApiCopyField,
  AiApiIconTile,
} from '@/components/AiApi/AiApiPrimitives';
import AiApiSetupGuide from '@/components/AiApi/AiApiSetupGuide';
import {
  Amounts,
  INPUT_STYLE,
  isEmail,
  leaveFor,
  PLACEHOLDER,
  Problem,
  Sheet,
  Submit,
  useAction,
  useAmount,
} from '@/components/AiApi/AiKeySheets';
import SheetTextInput from '@/components/Card/NewCardDetails/SpendMode/SheetTextInput';
import ReplayMask from '@/components/Support/ReplayMask';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import {
  forgetAiKeyTopUp,
  markAiKeyTopUp,
  readAiKeyTopUp,
  setBrowserAiKey,
} from '@/lib/aiKeyBrowser';
import { track } from '@/lib/analytics';
import {
  addAiKeyCredits,
  AiKeyProblem,
  canRetryAiKey,
  fetchAiKeyOverview,
  sendAiKeyLink,
} from '@/lib/api/ai-key';
import { pushApiKeyCreated } from '@/lib/gtm';

import { useAiKeyOverview } from './useAiKeyOverview';

import type { AiApiModel } from '@/lib/types/ai-api';

const PAGE = 'ai-api-3';
const DEFAULT_TOP_UP_USD = 10;
/** Long enough for a slow webhook, short enough not to leave someone staring. */
const PAYMENT_PATIENCE_MS = 60_000;

export type AiKeyFirstView = 'ready' | 'top-up' | 'paid' | 'find' | 'setup' | 'remove';

export type AiKeySetup = { baseUrl: string; model: string; models: AiApiModel[] };

type Props = {
  view: AiKeyFirstView | null;
  onView: (view: AiKeyFirstView | null) => void;
  secret: string | null;
  optionsUsd: number[];
  setup: AiKeySetup;
  onDashboard: () => void;
  onRemoved?: () => void;
};

const Heading = ({ title, body }: { title: string; body: string }) => (
  <View className="gap-3">
    <Text accessibilityRole="header" className="text-[20px] font-semibold text-white">
      {title}
    </Text>
    <Text className="text-[14px] leading-5 text-white/60">{body}</Text>
  </View>
);

const Success = ({ title, body }: { title: string; body: string }) => (
  <View className="items-center gap-2">
    <AiApiIconTile size={56} tone="brand">
      <CircleCheck size={28} color={AI_API_BRAND} strokeWidth={AI_API_ICON_STROKE} />
    </AiApiIconTile>
    <Text accessibilityRole="header" className="mt-1 text-[24px] font-semibold text-white">
      {title}
    </Text>
    <Text className="text-center text-[15px] leading-[21px] text-white/60">{body}</Text>
  </View>
);

/** Amber while something is still needed, green once it isn't. */
const Status = ({
  tone,
  icon,
  title,
  body,
}: {
  tone: 'waiting' | 'done';
  icon: ReactNode;
  title: string;
  body: string;
}) => (
  <View
    accessibilityLiveRegion="polite"
    className="flex-row items-center gap-3 rounded-2xl px-4 py-3.5"
    style={{
      backgroundColor: tone === 'done' ? 'rgba(148,242,127,0.1)' : 'rgba(255,193,88,0.1)',
    }}
  >
    {icon}
    <View className="flex-1 gap-0.5">
      <Text
        className="text-[15px] font-medium"
        style={{ color: tone === 'done' ? AI_API_BRAND : '#FFC158' }}
      >
        {title}
      </Text>
      <Text className="text-[13px] leading-[18px] text-white/60">{body}</Text>
    </View>
  </View>
);

const Credentials = ({ secret, baseUrl }: { secret: string; baseUrl: string }) => (
  <View className="gap-3.5 rounded-twice bg-[#262626] p-4">
    <AiApiCopyField
      label="API key"
      value={secret}
      onCopied={() => track(TRACKING_EVENTS.AI_API_KEY_COPIED)}
    />
    <View className="h-px bg-white/[0.08]" />
    <AiApiCopyField label="Base URL" value={`${baseUrl}/v1`} />
  </View>
);

const SetUp = ({ secret, setup }: { secret: string; setup: AiKeySetup }) => (
  <View className="gap-3">
    <Text className="text-[16px] font-semibold text-white">Set up your agent</Text>
    <AiApiSetupGuide {...setup} apiKey={secret} />
  </View>
);

/** B1: the key, before anything is paid. */
const Ready = ({ secret, setup, onView }: Pick<Props, 'setup' | 'onView'> & { secret: string }) => (
  <>
    <ReplayMask>
      <View className="gap-5">
        <Success
          title="Your key is ready"
          body="Copy it now and keep it safe. No account needed."
        />
        <Credentials secret={secret} baseUrl={setup.baseUrl} />
        <SetUp secret={secret} setup={setup} />
      </View>
    </ReplayMask>
    <Status
      tone="waiting"
      icon={<Wallet size={20} color="#FFC158" strokeWidth={AI_API_ICON_STROKE} />}
      title="Balance: $0.00"
      body="Top up and this key starts working right away."
    />
    <Submit label="Top up" busy={false} disabled={false} onPress={() => onView('top-up')} />
  </>
);

/** B2: an amount, then Stripe. */
const TopUp = ({ secret, optionsUsd }: Pick<Props, 'optionsUsd'> & { secret: string }) => {
  const [amountUsd, setAmountUsd] = useAmount(optionsUsd, DEFAULT_TOP_UP_USD);
  const pay = useAction(async () => {
    // Read now, not when the sheet opened: it is how the payment is told apart
    // from the ones before it on the way back.
    const { purchasedUsd } = await fetchAiKeyOverview(secret);
    if (!markAiKeyTopUp({ purchasedUsd, amountUsd })) {
      forgetAiKeyTopUp();
      throw new AiKeyProblem(
        'Your browser is blocking storage, so your key would be gone when you come back from Stripe. You weren’t charged. Allow storage for this site or try another browser.',
      );
    }
    const { url } = await addAiKeyCredits(secret, amountUsd, PAGE);
    track(TRACKING_EVENTS.AI_KEY_CHECKOUT_OPENED, {
      amount_usd: amountUsd,
      new_key: purchasedUsd === 0,
    });
    return leaveFor(url);
  });

  if (!optionsUsd.length) {
    return (
      <Heading
        title="Top up"
        body="Paying by card is unavailable right now. Please try again later."
      />
    );
  }
  return (
    <>
      <Heading title="Top up" body="Pick an amount. You pay by card on Stripe." />
      <Amounts options={optionsUsd} value={amountUsd} onPick={setAmountUsd} />
      <Text className="text-[13px] leading-[18px] text-white/50">
        No subscription. Your balance is only used when your agents run.
      </Text>
      <Problem>{pay.message}</Problem>
      <Submit
        label={`Continue to Stripe · ${formatAiApiLimit(amountUsd)}`}
        busy={pay.isPending}
        disabled={false}
        onPress={() => pay.mutate(undefined)}
      />
    </>
  );
};

/** B4: back from Stripe. The payment shows once Stripe has told the backend. */
const Paid = ({
  secret,
  setup,
  onView,
  onDashboard,
}: Pick<Props, 'setup' | 'onView' | 'onDashboard'> & { secret: string }) => {
  // This payment's own amount: what was bought can also rise from another device.
  const [topUp] = useState(() => readAiKeyTopUp() ?? { purchasedUsd: 0, amountUsd: 0 });
  const { purchasedUsd: before, amountUsd } = topUp;
  const [slow, setSlow] = useState(false);
  const { data, error, refetch } = useAiKeyOverview(secret, 4_000);
  // To the cent: the two are sums of cents kept as dollars.
  const landed = !!data && amountUsd > 0 && data.purchasedUsd - before > amountUsd - 0.005;
  const reported = useRef(false);

  useEffect(() => {
    if (landed) return;
    const timer = setTimeout(() => setSlow(true), PAYMENT_PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [landed]);
  useEffect(() => {
    if (!landed || !data || reported.current) return;
    reported.current = true;
    forgetAiKeyTopUp();
    track(TRACKING_EVENTS.AI_KEY_READY, { balance_usd: data.balanceUsd });
    // A key counts for the ads once it is paid for, as on the other pages.
    if (before === 0) pushApiKeyCreated(`${data.key.last4}-${Date.parse(data.key.createdAt)}`);
  }, [before, data, landed]);

  if (!landed && error) {
    const gone = !canRetryAiKey(error);
    return (
      <>
        <Heading
          title={gone ? 'This key no longer works' : 'We couldn’t check your payment'}
          body={
            gone
              ? 'It may have been replaced from a link sent to your email. If you paid, the credits are on the new key.'
              : 'If you paid, your credits are safe. Check your connection and try again.'
          }
        />
        <Submit
          label={gone ? 'Find my key' : 'Try again'}
          busy={false}
          disabled={false}
          onPress={() => (gone ? onView('find') : void refetch())}
        />
        <Submit
          secondary
          label="Open dashboard"
          busy={false}
          disabled={false}
          onPress={onDashboard}
        />
      </>
    );
  }
  if (!landed) {
    return (
      <>
        {slow ? null : <ActivityIndicator color={AI_API_BRAND} />}
        <Heading
          title={slow ? 'Still waiting for Stripe' : 'Confirming your payment'}
          body={
            slow
              ? 'This can take a few minutes. Your balance updates by itself on your dashboard, and you won’t be charged twice.'
              : 'This usually takes a few seconds.'
          }
        />
        <Submit
          secondary
          label="Open dashboard"
          busy={false}
          disabled={false}
          onPress={onDashboard}
        />
      </>
    );
  }
  const connected = !!data?.key.firstUsedAt;
  return (
    <>
      <ReplayMask>
        <View className="gap-5">
          <Success
            title={`${formatAiApiUsd(amountUsd)} added`}
            body={
              data?.email
                ? `Your key is live. If you lose it, we can send a new one to ${data.email}.`
                : 'Your key is live.'
            }
          />
          <Credentials secret={secret} baseUrl={setup.baseUrl} />
          <SetUp secret={secret} setup={setup} />
        </View>
      </ReplayMask>
      <Status
        tone={connected ? 'done' : 'waiting'}
        icon={
          connected ? (
            <CircleCheck size={20} color={AI_API_BRAND} />
          ) : (
            <ActivityIndicator color="#FFC158" size="small" />
          )
        }
        title={connected ? 'Connected' : 'Waiting for your first request'}
        body={
          connected
            ? 'Your agent has made a request with this key.'
            : 'This turns green when your agent connects.'
        }
      />
      <Submit label="Open dashboard" busy={false} disabled={false} onPress={onDashboard} />
    </>
  );
};

/** D2 and D3: a key from another device, or a link to a new one. */
const Find = ({ onDashboard }: Pick<Props, 'onDashboard'>) => {
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const typed = key.trim();
  const open = useAction(async () => {
    await fetchAiKeyOverview(typed);
    setBrowserAiKey(typed);
    onDashboard();
  });
  const link = useAction(async () => {
    track(TRACKING_EVENTS.AI_KEY_LINK_REQUESTED);
    return sendAiKeyLink(email.trim(), PAGE);
  });

  if (link.data) {
    return (
      <>
        <Heading
          title="Check your email"
          body={`If ${email.trim()} has paid for a key, a link is on its way. It works for 30 minutes.`}
        />
        <Submit
          secondary
          label="Use another email"
          busy={false}
          disabled={false}
          onPress={() => link.reset()}
        />
      </>
    );
  }
  return (
    <>
      <Heading title="Welcome back" body="Paste your API key to open its dashboard." />
      <ReplayMask>
        <SheetTextInput
          value={key}
          onChangeText={setKey}
          placeholder="sk_solid_ai_…"
          placeholderTextColor={PLACEHOLDER}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect={false}
          secureTextEntry
          selectionColor={AI_API_BRAND}
          accessibilityLabel="API key"
          style={INPUT_STYLE}
        />
      </ReplayMask>
      <Problem>{open.message}</Problem>
      <Submit
        label="Open dashboard"
        busy={open.isPending}
        disabled={!typed}
        onPress={() => open.mutate(undefined)}
      />
      <View className="gap-3 border-t border-white/[0.08] pt-5">
        <Text className="text-[16px] font-semibold text-white">Lost your key?</Text>
        <Text className="text-[14px] leading-5 text-white/60">
          Enter the email you paid with on Stripe. We’ll send a link to a new key with your balance.
          The old key stops working when you use it.
        </Text>
        <SheetTextInput
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          placeholderTextColor={PLACEHOLDER}
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          inputMode="email"
          selectionColor={AI_API_BRAND}
          accessibilityLabel="Email you paid with"
          style={INPUT_STYLE}
        />
        <Problem>{link.message}</Problem>
        <Submit
          secondary
          label="Email me a link"
          busy={link.isPending}
          disabled={!isEmail(email)}
          onPress={() => link.mutate(undefined)}
        />
      </View>
    </>
  );
};

/** Holding the key is being signed in, so leaving means letting go of it. */
const Remove = ({
  secret,
  onView,
  onRemoved,
}: Pick<Props, 'onView' | 'onRemoved'> & { secret: string }) => {
  const { data } = useAiKeyOverview(secret);
  return (
    <>
      <Heading
        title="Sign out of this browser?"
        body={
          data?.email
            ? `The key keeps working. To come back, paste it or get a link at ${data.email}.`
            : 'The key keeps working, but nothing has been paid for it, so we can’t send it to you again. Copy it first if you want to keep it.'
        }
      />
      <ReplayMask>
        <View className="rounded-twice bg-[#262626] p-4">
          <AiApiCopyField label="API key" value={secret} />
        </View>
      </ReplayMask>
      <View className="gap-3">
        <Submit
          label="Sign out"
          busy={false}
          disabled={false}
          onPress={() => {
            onView(null);
            setBrowserAiKey(null);
            onRemoved?.();
          }}
        />
        <Submit
          secondary
          label="Stay signed in"
          busy={false}
          disabled={false}
          onPress={() => onView(null)}
        />
      </View>
    </>
  );
};

const TITLES: Record<AiKeyFirstView, string> = {
  ready: 'Your API key',
  'top-up': 'Top up',
  paid: 'Payment received',
  find: 'Welcome back',
  setup: 'Set up an agent',
  remove: 'Sign out',
};

/** Every step of `/ai-api-3` that opens over the page, one sheet at a time. */
const AiKeyFirstSheet = ({
  view,
  onView,
  secret,
  optionsUsd,
  setup,
  onDashboard,
  onRemoved,
}: Props) => {
  // The last step stays drawn while the sheet slides away.
  const [shown, setShown] = useState(view);
  if (view && view !== shown) setShown(view);

  const body = () => {
    if (shown === 'find') return <Find onDashboard={onDashboard} />;
    if (!secret) return null;
    if (shown === 'ready') return <Ready secret={secret} setup={setup} onView={onView} />;
    if (shown === 'top-up') return <TopUp secret={secret} optionsUsd={optionsUsd} />;
    if (shown === 'paid')
      return <Paid secret={secret} setup={setup} onView={onView} onDashboard={onDashboard} />;
    if (shown === 'remove') return <Remove secret={secret} onView={onView} onRemoved={onRemoved} />;
    if (shown === 'setup')
      return (
        <ReplayMask>
          <View className="gap-5">
            <Credentials secret={secret} baseUrl={setup.baseUrl} />
            <SetUp secret={secret} setup={setup} />
          </View>
        </ReplayMask>
      );
    return null;
  };

  return (
    <Sheet
      title={shown ? TITLES[shown] : 'Your API key'}
      contentKey={`ai-key-first-${shown}`}
      isOpen={!!view}
      onOpenChange={open => {
        if (!open) onView(null);
      }}
    >
      {body()}
    </Sheet>
  );
};

export default AiKeyFirstSheet;
