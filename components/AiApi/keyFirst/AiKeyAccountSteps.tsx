import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { type Href, Link, router } from 'expo-router';

import LoginKeyIcon from '@/assets/images/login_key_icon';
import { isEmail, Problem, Submit } from '@/components/AiApi/AiKeySheets';
import { useStillHere } from '@/components/AiApi/keyFirst/useStillHere';
import { Checkbox } from '@/components/ui/checkbox';
import Input from '@/components/ui/input';
import { OtpInput } from '@/components/ui/otp-input';
import { Text } from '@/components/ui/text';
import {
  BOT_CHECK_FAILED_CODE,
  BOT_CHECK_FAILED_MESSAGE,
  EMAIL_DOMAIN_NOT_ALLOWED_CODE,
  EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE,
  isRateLimitedError,
  loginErrorMessage,
} from '@/constants/errors';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import useUser from '@/hooks/useUser';
import { track } from '@/lib/analytics';
import { emailExists, initSignupOtp, verifySignupOtp } from '@/lib/api';
import { getUserErrorMessage } from '@/lib/errors';
import { isSharedReviewAccessEmail } from '@/lib/reviewerAccess';
import { prepareOtpCode } from '@/lib/turnkeyOtp';
import { getReferralCodeForSignup } from '@/lib/utils/referral';
import { useSignupFlowStore } from '@/store/useSignupFlowStore';
import { useUserStore } from '@/store/useUserStore';

import AiKeyAccountLayout, { AiKeyTitle } from './AiKeyAccountLayout';

const CODE_LENGTH = 6;
const RESEND_AFTER_MS = 60_000;
/** Where these steps show up in the events they share with the app's own sign-up. */
const SOURCE = { context: 'signup', source: 'ai-api-3' } as const;

type Step = 'email' | 'code' | 'existing';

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
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} hitSlop={8}>
      <Text className={`text-[14px] font-semibold ${disabled ? 'text-white/40' : 'text-brand'}`}>
        {action}
      </Text>
    </Pressable>
  </View>
);

const Legal = ({ href, children }: { href: string; children: string }) => (
  <Link href={href as Href} target="_blank" className="text-white/50 web:hover:text-white">
    {children}
  </Link>
);

/** What to say when no code could be sent. */
const sendProblem = (error: any): string => {
  if (error?.code === EMAIL_DOMAIN_NOT_ALLOWED_CODE) return EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE;
  if (error?.code === BOT_CHECK_FAILED_CODE) return BOT_CHECK_FAILED_MESSAGE;
  // Turnkey's own limit, which has no code of its own.
  if (
    isRateLimitedError(error) ||
    /Max number of OTPs|please wait and try again|Turnkey error 3/.test(String(error?.message))
  ) {
    return 'Too many codes requested. Wait a few minutes, then try again.';
  }
  return 'We couldn’t send the code. Please try again.';
};

/**
 * An account for someone who has a key and wants to top it up: an email, its
 * code, then the app's own passkey step. No username is asked for: the server
 * makes one from the email. An email that has an
 * account logs in instead. Either way the app returns to this page, which
 * saves the key.
 */
const AiKeyAccountSteps = () => {
  const { handleLogin } = useUser();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const lastSentAt = useSignupFlowStore(state => state.lastOtpSentAt);
  const tried = useRef('');
  const here = useStillHere();
  const address = email.trim();

  useEffect(() => {
    if (step !== 'code' || !lastSentAt) return;
    const tick = () =>
      setWait(Math.max(0, Math.ceil((lastSentAt + RESEND_AFTER_MS - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [step, lastSentAt]);

  const go = (next: Step) => {
    setProblem(null);
    setCode('');
    tried.current = '';
    setStep(next);
  };

  /** One thing at a time: a second press would send a second code or prompt. */
  const run = async (work: () => Promise<void>, explain: (error: any) => string) => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(explain(error));
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    track(TRACKING_EVENTS.EMAIL_OTP_REQUESTED, { email: address, ...SOURCE });
    const sent = await initSignupOtp(address);
    const flow = useSignupFlowStore.getState();
    flow.setOtpId(sent.otpId, sent.otpEncryptionTargetBundle);
    flow.setLastOtpSentAt(Date.now());
  };

  const submitEmail = () => {
    if (!isEmail(address)) {
      setProblem('Please enter a valid email address');
      return;
    }
    void run(async () => {
      const exists = await emailExists(address);
      if (!here.current) return;
      if (exists && !isSharedReviewAccessEmail(address)) {
        track(TRACKING_EVENTS.AI_KEY_ACCOUNT_FOUND);
        go('existing');
        return;
      }
      // Nothing of an earlier sign-up, like its passkey, may go with this one.
      const flow = useSignupFlowStore.getState();
      const referral = getReferralCodeForSignup();
      flow.reset();
      if (referral) flow.setReferralCode(referral);
      flow.setEmail(address);
      flow.setMarketingConsent(consent);
      flow.setFromAiKey(true);
      await send();
      track(TRACKING_EVENTS.EMAIL_SUBMITTED, { email: address, ...SOURCE });
      go('code');
    }, sendProblem);
  };

  const submitCode = (typed: string) => {
    // Typed in full it goes by itself: not twice for the same code.
    if (typed.length !== CODE_LENGTH) return;
    tried.current = typed;
    void run(
      async () => {
        const flow = useSignupFlowStore.getState();
        const prepared = await prepareOtpCode(typed, flow.otpEncryptionTargetBundle);
        const { verificationToken } = await verifySignupOtp(
          flow.otpId,
          prepared.body,
          flow.email,
          flow.referralCode || undefined,
          flow.marketingConsent,
        );
        // Someone who went back to their key isn't pulled into sign-up again.
        if (!here.current) return;
        flow.setVerificationToken(verificationToken);
        track(TRACKING_EVENTS.EMAIL_OTP_VERIFIED, { email: flow.email, ...SOURCE });
        // The app's review account exists already, with no passkey.
        const review = isSharedReviewAccessEmail(flow.email);
        useUserStore.getState().setRedirectFrom(String(path.AI_KEY_ACCOUNT));
        flow.setStep(review ? 'creating' : 'passkey');
        router.push(review ? path.SIGNUP_CREATING : path.SIGNUP_PASSKEY);
      },
      error => {
        const message =
          getUserErrorMessage(error, { action: 'sign_up' }) ||
          'Invalid verification code. Try again.';
        track(TRACKING_EVENTS.EMAIL_VERIFICATION_FAILED, {
          email: address,
          error: message,
          error_type: 'otp_verification_failed',
          ...SOURCE,
        });
        return message;
      },
    );
  };

  const logIn = () =>
    void run(
      async () => {
        const { setRedirectFrom } = useUserStore.getState();
        setRedirectFrom(String(path.AI_KEY_ACCOUNT));
        try {
          await handleLogin();
        } catch (error) {
          // A later login, from anywhere else, must not end up here.
          setRedirectFrom(null);
          throw error;
        }
      },
      error => loginErrorMessage(error),
    );

  if (step === 'existing') {
    return (
      <AiKeyAccountLayout step="Log in">
        <View className="mb-8 h-[72px] w-[72px] items-center justify-center self-center rounded-full bg-brand">
          <Text className="text-[32px] font-semibold text-black">{address[0].toUpperCase()}</Text>
        </View>
        <AiKeyTitle title="You already have an account">
          {`${address} is registered with Solid. Log in and we’ll add this API key to your account.`}
        </AiKeyTitle>
        <View className="gap-3">
          <Problem>{problem}</Problem>
          <Submit
            label="Log in with passkey"
            icon={<LoginKeyIcon color="#000" />}
            busy={busy}
            disabled={false}
            onPress={logIn}
          />
        </View>
        <View className="mt-8">
          <Ask
            question="Not you?"
            action="Use another email"
            disabled={busy}
            onPress={() => go('email')}
          />
        </View>
      </AiKeyAccountLayout>
    );
  }

  if (step === 'code') {
    return (
      <AiKeyAccountLayout step="Create account">
        <AiKeyTitle title="Check your email">{`Enter the 6-digit code we sent to ${address}`}</AiKeyTitle>
        <OtpInput
          value={code}
          length={CODE_LENGTH}
          error={!!problem}
          disabled={busy}
          boxClassName="bg-[#262626] md:h-[60px] md:w-[63px] web:focus-within:border-white/70"
          onChange={next => {
            setCode(next);
            setProblem(null);
            if (next !== tried.current) submitCode(next);
          }}
        />
        <View className="mt-7 gap-3">
          <Problem>{problem}</Problem>
          <Submit
            label="Continue"
            busy={busy}
            disabled={code.length !== CODE_LENGTH}
            onPress={() => submitCode(code)}
          />
        </View>
        <View className="mt-7 gap-7">
          <Ask
            question="Didn’t get it?"
            action={wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
            disabled={wait > 0 || busy}
            onPress={() =>
              void run(async () => {
                await send();
                go('code');
              }, sendProblem)
            }
          />
          <Ask
            question="Wrong email?"
            action="Change it"
            disabled={busy}
            onPress={() => go('email')}
          />
        </View>
      </AiKeyAccountLayout>
    );
  }

  return (
    <AiKeyAccountLayout step="Create account">
      <AiKeyTitle title="Create your account">
        You need one to top up. Your API key stays the same.
      </AiKeyTitle>
      <View className="gap-4">
        <View className="gap-2">
          <Text className="text-[14px] text-white/60">Email</Text>
          <Input
            value={email}
            onChangeText={text => {
              setEmail(text);
              setProblem(null);
            }}
            onSubmitEditing={submitEmail}
            // The steps after this one show the address that was checked.
            editable={!busy}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoFocus
            accessibilityLabel="Email"
            className="rounded-2xl border-white/30 bg-[#262626] px-5 text-[16px] font-normal"
            error={!!problem}
          />
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: consent }}
          onPress={() => setConsent(!consent)}
          className="flex-row items-center gap-3"
        >
          <Checkbox
            checked={consent}
            onCheckedChange={setConsent}
            className={consent ? 'h-5 w-5 rounded-md' : 'h-5 w-5 rounded-md border border-white/40'}
          />
          <Text className="flex-1 text-[14px] text-white/60">
            Send me news and offers from Solid
          </Text>
        </Pressable>
        <Problem>{problem}</Problem>
        <Submit label="Continue" busy={busy} disabled={!address} onPress={submitEmail} />
      </View>
      <View className="mt-7">
        <Ask
          question="Already have a Solid account?"
          action="Log in"
          disabled={busy}
          onPress={logIn}
        />
      </View>
      <Text className="mt-8 text-center text-[13px] leading-[18px] text-white/50">
        By continuing, you agree to the{'\n'}
        <Legal href="https://solid.xyz/terms">Terms and Conditions</Legal> and{' '}
        <Legal href="https://solid.xyz/privacy">Privacy Policy</Legal>.
      </Text>
    </AiKeyAccountLayout>
  );
};

export default AiKeyAccountSteps;
