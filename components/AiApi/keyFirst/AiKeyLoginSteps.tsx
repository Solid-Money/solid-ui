import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { type Href, Link } from 'expo-router';
import { Mail } from 'lucide-react-native';

import { formatAiApiAmount } from '@/components/AiApi/aiApiPage';
import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import {
  INPUT_STYLE,
  isEmail,
  PLACEHOLDER,
  Problem,
  Submit,
  useAction,
} from '@/components/AiApi/AiKeySheets';
import { webLink } from '@/components/AiApi/workspace/AiWorkspaceParts';
import SheetTextInput from '@/components/Card/NewCardDetails/SpendMode/SheetTextInput';
import { Checkbox } from '@/components/ui/checkbox';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useDimension } from '@/hooks/useDimension';
import { campaignForAiKey } from '@/lib/aiApiAttribution';
import { type AiLoginWait, mailboxOf } from '@/lib/aiLoginWait';
import { track } from '@/lib/analytics';
import { type AiFirstTopUpBonus, sendAiLoginLink } from '@/lib/api/ai-key';
import { getAsset } from '@/lib/assets';

import { AiKeyBadge, AiKeyTitle } from './AiKeyAccountLayout';
import { BonusLine } from './FirstTopUpBonus';

/** A link by email, and when the next one can be asked for. */
export const useSendAiLoginLink = (onSent: (wait: AiLoginWait) => void) =>
  useAction(async (input: { email: string; marketingConsent?: boolean }) => {
    const email = input.email.trim();
    const { resendInSeconds } = await sendAiLoginLink({
      ...campaignForAiKey('ai-key'),
      email,
      marketingConsent: input.marketingConsent,
    });
    track(TRACKING_EVENTS.AI_KEY_LOGIN_LINK_SENT);
    const sentAt = Date.now();
    onSent({ email, sentAt, resendAt: sentAt + resendInSeconds * 1000 });
  });
type SendLink = ReturnType<typeof useSendAiLoginLink>;

const Ask = ({
  question,
  action,
  onPress,
  disabled = false,
}: {
  question: string;
  action: string;
  onPress: () => void;
  disabled?: boolean;
}) => (
  <View className="flex-row flex-wrap items-center justify-center gap-1">
    <Text className="text-[14px] text-white/60">{question}</Text>
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={8}
      className="active:opacity-70"
    >
      {/* Inline colour, not a class: see LIMIT_LABEL in AiApiPrimitives.tsx. */}
      <Text
        className="text-[14px] font-semibold"
        style={{ color: disabled ? 'rgba(255,255,255,0.4)' : AI_API_BRAND }}
      >
        {action}
      </Text>
    </Pressable>
  </View>
);

const Legal = ({ href, children }: { href: string; children: string }) => (
  <Link
    href={href as Href}
    target="_blank"
    className="text-white/50 underline web:hover:text-white"
  >
    {children}
  </Link>
);

export const EnterEmail = ({
  initialEmail,
  send,
  bonus,
  title = 'Get your API key',
  body = 'Enter your email and we’ll send you a link. No password needed.',
}: {
  initialEmail: string;
  send: SendLink;
  /** What a new customer gets, while there is something. */
  bonus: AiFirstTopUpBonus | null;
  /** For a page that logs in on the way to something else. */
  title?: string;
  body?: string;
}) => {
  const { isDesktop } = useDimension();
  const [email, setEmail] = useState(initialEmail);
  const [consent, setConsent] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const submit = () => {
    if (send.isPending) return;
    if (!isEmail(email)) return setInvalid(true);
    send.mutate({ email, marketingConsent: consent });
  };
  return (
    <>
      <AiKeyTitle title={title}>{body}</AiKeyTitle>
      <View className="gap-4">
        <View className="gap-2">
          <Text className="text-[14px] text-white/60">Email</Text>
          <SheetTextInput
            value={email}
            onChangeText={text => {
              setEmail(text);
              setInvalid(false);
            }}
            onSubmitEditing={submit}
            // The next step says where the link went.
            editable={!send.isPending}
            autoFocus={isDesktop}
            placeholder="you@example.com"
            placeholderTextColor={PLACEHOLDER}
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardType="email-address"
            inputMode="email"
            enterKeyHint="go"
            selectionColor={AI_API_BRAND}
            accessibilityLabel="Email"
            style={{
              ...INPUT_STYLE,
              borderColor: 'rgba(255,255,255,0.35)',
              borderRadius: 16,
              paddingHorizontal: 18,
              paddingVertical: 16,
            }}
          />
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
          aria-checked={consent}
          onPress={() => setConsent(!consent)}
          className="flex-row items-center gap-3 self-start"
        >
          <Checkbox
            checked={consent}
            onCheckedChange={setConsent}
            className={consent ? 'h-5 w-5 rounded-md' : 'h-5 w-5 rounded-md border border-white/35'}
          />
          <Text className="text-[14px] text-white/60">Send me news and offers from Solid</Text>
        </Pressable>
        <Problem>{invalid ? 'Enter a valid email address.' : send.message}</Problem>
        <Submit
          label="Email me a link"
          busy={send.isPending}
          disabled={!email.trim()}
          onPress={submit}
        />
        {bonus ? (
          <BonusLine icon centered>
            {`New customers get ${formatAiApiAmount(bonus.bonusUsd)} extra on a first ${formatAiApiAmount(bonus.minimumUsd)}+ top-up.`}
          </BonusLine>
        ) : null}
      </View>
      <Text className="text-center text-[14px] text-white/60">
        Already have a Solid account? Use the same email.
      </Text>
      <Text className="text-center text-[13px] leading-[18px] text-white/50">
        By continuing, you agree to the{'\n'}
        <Legal href="https://solid.xyz/terms">Terms and Conditions</Legal> and{' '}
        <Legal href="https://solid.xyz/privacy">Privacy Policy</Legal>.
      </Text>
    </>
  );
};

const useSecondsUntil = (at: number) => {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((at - now) / 1000));
  const waiting = left > 0;
  useEffect(() => {
    setNow(Date.now());
  }, [at]);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);
  return left;
};

export const CheckEmail = ({
  wait,
  send,
  onChange,
  then = 'Open it to get your API key.',
}: {
  wait: AiLoginWait;
  send: SendLink;
  onChange: () => void;
  /** What opening the link leads to. */
  then?: string;
}) => {
  const seconds = useSecondsUntil(wait.resendAt);
  const [resent, setResent] = useState(false);
  const mailbox = mailboxOf(wait.email);
  return (
    <>
      <AiKeyBadge>
        <Image
          source={getAsset('images/ai-api/pay/mail.svg')}
          style={{ width: 38, height: 38 }}
          contentFit="contain"
        />
      </AiKeyBadge>
      <AiKeyTitle title="Check your email">
        We sent a link to {wait.email}. {then}
      </AiKeyTitle>
      {mailbox ? (
        <Pressable
          {...webLink(mailbox.url)}
          className="h-[52px] w-full items-center justify-center rounded-full bg-brand active:opacity-80"
        >
          <Text className="text-[16px] font-bold text-[#0F120F]">Open {mailbox.name}</Text>
        </Pressable>
      ) : null}
      <View className="gap-6">
        <Problem>{send.message}</Problem>
        <Ask
          question={resent && !send.message ? 'We sent a new link.' : 'Didn’t get it?'}
          action={seconds > 0 ? `Send a new link in ${seconds}s` : 'Send a new link'}
          disabled={seconds > 0 || send.isPending}
          onPress={() => send.mutate({ email: wait.email }, { onSuccess: () => setResent(true) })}
        />
        <Ask
          question="Wrong email?"
          action="Change it"
          disabled={send.isPending}
          onPress={onChange}
        />
      </View>
      <Text className="text-center text-[13px] leading-[18px] text-white/50">
        The link works once, for 15 minutes. If you don’t see it, check your spam folder.
      </Text>
    </>
  );
};

/** A step with one thing to do about a link that didn't open an account, or didn't work. */
export const LinkTrouble = ({
  title,
  body,
  action,
  footer,
}: {
  title: string;
  body: string;
  action: ReactNode;
  footer: ReactNode;
}) => (
  <>
    <AiKeyBadge size={72} solid>
      <Text className="text-[34px] font-bold leading-[42px] text-[#0F120F]">!</Text>
    </AiKeyBadge>
    <AiKeyTitle title={title}>{body}</AiKeyTitle>
    {action}
    {footer}
  </>
);

export const LinkExpired = ({
  email,
  send,
  onAnother,
}: {
  email: string | null;
  send: SendLink;
  onAnother: () => void;
}) => (
  <LinkTrouble
    title="This link has expired"
    body={`Links work once, for 15 minutes.\n${
      email ? `We can send a new one to ${email}.` : 'Enter your email to get a new one.'
    }`}
    action={
      <View className="gap-3">
        <Problem>{send.message}</Problem>
        <Submit
          label="Send a new link"
          icon={<Mail size={18} color="#0F120F" />}
          busy={send.isPending}
          disabled={false}
          onPress={() => (email ? send.mutate({ email }) : onAnother())}
        />
      </View>
    }
    footer={
      email ? (
        <Ask
          question="Not you?"
          action="Use another email"
          disabled={send.isPending}
          onPress={onAnother}
        />
      ) : null
    }
  />
);

export const LinkFailed = ({
  message,
  onRetry,
  onAnother,
}: {
  message: string;
  onRetry: () => void;
  onAnother: () => void;
}) => (
  <LinkTrouble
    title="We couldn’t log you in"
    body={message}
    action={<Submit label="Try again" busy={false} disabled={false} onPress={onRetry} />}
    footer={<Ask question="Still not working?" action="Get a new link" onPress={onAnother} />}
  />
);
