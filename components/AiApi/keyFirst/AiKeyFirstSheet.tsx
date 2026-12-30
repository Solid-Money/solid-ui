import { useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { formatAiApiLimit } from '@/components/AiApi/aiApiFormat';
import { formatAiApiAmount } from '@/components/AiApi/aiApiPage';
import { AI_API_BRAND, AiApiCopyField } from '@/components/AiApi/AiApiPrimitives';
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
import { clearAiChats } from '@/lib/aiChat';
import { forgetAiKeyTopUp, markAiKeyTopUp, setBrowserAiKey } from '@/lib/aiKeyBrowser';
import { track } from '@/lib/analytics';
import { addAiKeyCredits, AiKeyProblem, fetchAiKeyOverview, sendAiKeyLink } from '@/lib/api/ai-key';

import { useAiKeyOverview } from './useAiKeyOverview';

const PAGE = 'ai-api-3';
const DEFAULT_TOP_UP_USD = 10;

export type AiKeyFirstView = 'top-up' | 'find' | 'remove';

type Props = {
  view: AiKeyFirstView | null;
  onView: (view: AiKeyFirstView | null) => void;
  secret: string | null;
  optionsUsd: number[];
  onDashboard: () => void;
  onRemoved?: () => void;
};

const Heading = ({ title, body }: { title: string; body: string }) => (
  <View className="gap-3">
    <Text accessibilityRole="header" className="pr-10 text-[20px] font-semibold text-white">
      {title}
    </Text>
    <Text className="text-[14px] leading-5 text-white/60">{body}</Text>
  </View>
);

/** An amount, then Stripe. */
const TopUp = ({ secret, optionsUsd }: Pick<Props, 'optionsUsd'> & { secret: string }) => {
  const { data } = useAiKeyOverview(secret);
  const minimumUsd = data?.minimumUsd ?? 0;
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
      <Heading
        title="Top up"
        body="One balance for chat and your API keys. You only pay for what you use."
      />
      <Amounts label="Amount" options={optionsUsd} value={amountUsd} onPick={setAmountUsd} />
      {minimumUsd > 0 ? (
        <Text className="text-[14px] leading-5 text-white/80">
          Keep at least {formatAiApiAmount(minimumUsd)} in your balance. Requests stop below that.
        </Text>
      ) : null}
      <Text className="text-[13px] leading-[18px] text-white/50">
        No subscription. You pay once by card, Apple Pay or Google Pay on Stripe’s secure page.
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

/** A key from another device, or a link to a new one. */
const Find = ({ onDashboard }: Pick<Props, 'onDashboard'>) => {
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const typed = key.trim();
  const open = useAction(async () => {
    await fetchAiKeyOverview(typed);
    forgetAiKeyTopUp();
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
          body={`If ${email.trim()} has a key, a link is on its way. It works for 30 minutes.`}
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
          Enter the email of your account, or the one you paid with. We’ll send a link to a new key
          with your balance. Your old keys stop working when you use it.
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
          accessibilityLabel="Email of your account"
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
  const queries = useQueryClient();
  return (
    <>
      <Heading
        title="Remove your key from this browser?"
        body={
          data?.email
            ? `Your chats here are deleted. The key keeps working: to come back, paste it or get a link at ${data.email}.`
            : 'Your chats here are deleted. This key isn’t saved to an account, so we can’t send it to you again. Copy it first if you want to keep it.'
        }
      />
      <ReplayMask>
        <View className="rounded-twice bg-[#262626] p-4">
          <AiApiCopyField label="API key" value={secret} />
        </View>
      </ReplayMask>
      <View className="gap-3">
        <Submit
          label="Remove key"
          busy={false}
          disabled={false}
          onPress={() => {
            onView(null);
            clearAiChats();
            setBrowserAiKey(null);
            queries.removeQueries({ queryKey: ['ai-key-overview'] });
            onRemoved?.();
          }}
        />
        <Submit
          secondary
          label="Keep it"
          busy={false}
          disabled={false}
          onPress={() => onView(null)}
        />
      </View>
    </>
  );
};

const TITLES: Record<AiKeyFirstView, string> = {
  'top-up': 'Top up',
  find: 'Welcome back',
  remove: 'Remove key',
};

/** Every step of `/ai-api-3` that opens over the page, one sheet at a time. */
const AiKeyFirstSheet = ({ view, onView, secret, optionsUsd, onDashboard, onRemoved }: Props) => {
  // The last step stays drawn while the sheet slides away.
  const [shown, setShown] = useState(view);
  if (view && view !== shown) setShown(view);

  const body = () => {
    if (shown === 'find') return <Find onDashboard={onDashboard} />;
    if (!secret) return null;
    if (shown === 'top-up') return <TopUp secret={secret} optionsUsd={optionsUsd} />;
    if (shown === 'remove') return <Remove secret={secret} onView={onView} onRemoved={onRemoved} />;
    return null;
  };

  return (
    <Sheet
      title={shown ? TITLES[shown] : 'Top up'}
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
