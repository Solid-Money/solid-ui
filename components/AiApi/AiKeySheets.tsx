import { type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, type TextStyle, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { X } from 'lucide-react-native';
import { z } from 'zod';

import CardBottomSheet from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet';
import {
  type CardSheetBody,
  sheetBodyInset,
} from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet.types';
import SheetTextInput from '@/components/Card/NewCardDetails/SpendMode/SheetTextInput';
import ReplayMask from '@/components/Support/ReplayMask';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useDimension } from '@/hooks/useDimension';
import { campaignForAiKey } from '@/lib/aiApiAttribution';
import { keepAiKeyClaim } from '@/lib/aiKeyClaim';
import { track } from '@/lib/analytics';
import {
  addAiKeyCredits,
  aiKeyErrorMessage,
  AiKeyProblem,
  buyAiKey,
  fetchAiKeyBalance,
  sendAiKeyLink,
} from '@/lib/api/ai-key';
import { cn } from '@/lib/utils';

import { formatAiApiLimit, formatAiApiUsd } from './aiApiFormat';
import { AI_API_BRAND, AI_API_DANGER } from './AiApiPrimitives';

export const INPUT_STYLE: TextStyle = {
  width: '100%',
  borderRadius: 14,
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.25)',
  backgroundColor: '#262626',
  paddingHorizontal: 16,
  paddingVertical: 14,
  fontSize: 16,
  fontFamily: 'MonaSans_500Medium',
  color: '#FFFFFF',
};
export const PLACEHOLDER = 'rgba(255,255,255,0.35)';
const DEFAULT_AMOUNT_USD = 25;

export const isEmail = (text: string) => z.email().safeParse(text.trim()).success;

/** Leave for Stripe. Never settles, so the button keeps its spinner until the page goes. */
export const leaveFor = (url: string) => {
  window.location.assign(url);
  return new Promise<never>(() => undefined);
};

/** A mutation whose failure is shown as the backend worded it. */
export const useAction = <Input, Output>(run: (input: Input) => Promise<Output>) => {
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: run,
    onMutate: () => setError(null),
    onError: async failure => setError(await aiKeyErrorMessage(failure)),
  });
  return { ...mutation, message: error, clear: () => setError(null) };
};

export const Submit = ({
  label,
  busy,
  disabled,
  onPress,
  secondary = false,
  icon,
}: {
  label: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
  secondary?: boolean;
  icon?: ReactNode;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ disabled: disabled || busy, busy }}
    disabled={disabled || busy}
    onPress={onPress}
    className={cn(
      'h-[52px] w-full flex-row items-center justify-center gap-2 rounded-full active:opacity-80',
      secondary ? 'bg-[#333333]' : 'bg-brand',
      (disabled || busy) && 'opacity-50',
    )}
  >
    {busy ? <ActivityIndicator size="small" color={secondary ? 'white' : 'black'} /> : icon}
    <Text className="text-[16px] font-bold" style={{ color: secondary ? '#FFFFFF' : '#000000' }}>
      {label}
    </Text>
  </Pressable>
);

export const Problem = ({ children }: { children: string | null }) =>
  children ? (
    <Text
      accessibilityLiveRegion="polite"
      className="text-[13px] leading-[18px]"
      style={{ color: AI_API_DANGER }}
    >
      {children}
    </Text>
  ) : null;

export const Amounts = ({
  label = 'Credits',
  large = false,
  options,
  value,
  disabled = false,
  onPick,
}: {
  label?: string;
  /** As in the top up popup. */
  large?: boolean;
  options: number[];
  value: number;
  disabled?: boolean;
  onPick: (amount: number) => void;
}) => (
  <View className="gap-2">
    <Text className="text-[13px] text-white/55">{label}</Text>
    <View accessibilityRole="radiogroup" className="flex-row gap-2">
      {options.map(option => {
        const checked = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked, disabled }}
            aria-checked={checked}
            disabled={disabled}
            onPress={() => onPick(option)}
            className={cn(
              'flex-1 items-center justify-center rounded-full active:opacity-80',
              large ? 'h-[46px]' : 'py-2.5',
            )}
            style={{
              backgroundColor: checked ? '#FFFFFF' : large ? '#2B2B2B' : '#262626',
              opacity: disabled ? 0.5 : 1,
            }}
          >
            {/* Inline, not classes: see LIMIT_LABEL in AiApiPrimitives.tsx. */}
            <Text
              className="text-[15px]"
              style={{
                color: checked ? '#000000' : '#FFFFFF',
                fontFamily: checked ? 'MonaSans_600SemiBold' : 'MonaSans_500Medium',
              }}
            >
              {formatAiApiLimit(option)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  </View>
);

const startAmount = (options: number[], preferred: number) =>
  options.includes(preferred) ? preferred : options[0];

/** The picked amount while it is on offer: the options can load after the sheet opens. */
export const useAmount = (options: number[], preferred = DEFAULT_AMOUNT_USD) => {
  const [picked, setPicked] = useState<number | null>(null);
  const amountUsd =
    picked !== null && options.includes(picked) ? picked : startAmount(options, preferred);
  return [amountUsd, setPicked] as const;
};

export const Sheet = ({
  title,
  contentKey,
  isOpen,
  onOpenChange,
  maxWidth,
  roomy = false,
  children,
}: {
  title: string;
  contentKey: string;
  /** On a desktop, for more than a form. */
  maxWidth?: number;
  /** The wider margins of the top up popup, whose title is a 36pt row. */
  roomy?: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) => {
  const { isDesktop } = useDimension();
  return (
    <CardBottomSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      contentKey={contentKey}
      fullBleed={
        isDesktop
          ? {
              title,
              radius: roomy ? 28 : 30,
              backgroundColor: '#1C1C1C',
              maxWidth,
              borderColor: roomy ? 'rgba(255,255,255,0.1)' : undefined,
            }
          : undefined
      }
      designTop={isDesktop ? (roomy ? 28 : 24) : 37}
      designBottom={isDesktop && roomy ? 20 : 34}
      scrollable
    >
      {({ topPadding, presentation }: CardSheetBody) => (
        <View
          style={{
            paddingTop: topPadding,
            paddingHorizontal: roomy
              ? isDesktop
                ? 28
                : 16
              : presentation === 'modal'
                ? 17
                : sheetBodyInset(presentation),
          }}
          className="w-full gap-5 pb-2"
        >
          {children}
          {/* After the content for the keyboard, over its first line to look at. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => onOpenChange(false)}
            hitSlop={6}
            className="absolute h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] active:opacity-70 web:hover:bg-white/[0.14]"
            style={{
              top: roomy ? topPadding : topPadding - 5,
              right: roomy ? (isDesktop ? 28 : 16) : 12,
            }}
          >
            <X size={18} color="white" />
          </Pressable>
        </View>
      )}
    </CardBottomSheet>
  );
};

type SheetProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  optionsUsd: number[];
};

const BuyKeyForm = ({
  optionsUsd,
  inviteOnly,
}: Pick<SheetProps, 'optionsUsd'> & { inviteOnly: boolean }) => {
  const [email, setEmail] = useState('');
  const [amountUsd, setAmountUsd] = useAmount(optionsUsd);
  const buy = useAction(async () => {
    const checkout = await buyAiKey({
      email: email.trim(),
      amountUsd,
      // No account to tie the ad to: the purchase is the owner.
      ...campaignForAiKey('ai-key'),
    });
    // Without it, the buyer would come back from paying to a key they can't open.
    if (!keepAiKeyClaim(checkout.sessionId, checkout.claimToken)) {
      throw new AiKeyProblem(
        'Your browser is blocking storage, which we need to give you the key. You weren’t charged. Allow storage for this site or try another browser.',
      );
    }
    track(TRACKING_EVENTS.AI_KEY_CHECKOUT_OPENED, { amount_usd: amountUsd, new_key: true });
    return leaveFor(checkout.url);
  });

  return (
    <>
      <View className="gap-3">
        <Text className="pr-10 text-[20px] font-semibold text-white">Get your API key</Text>
        <Text className="text-[14px] leading-5 text-white/60">
          {inviteOnly
            ? 'Invite-only for now. Enter the email of your invited Solid account, then pay by card.'
            : 'Buy credits by card and your key is ready right after. No account needed.'}
        </Text>
      </View>
      <View className="gap-2">
        <Text className="text-[13px] text-white/55">Email</Text>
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
          accessibilityLabel="Email"
          style={INPUT_STYLE}
        />
        <Text className="text-[13px] leading-[18px] text-white/50">
          We use it to send you a new key if you lose this one.
        </Text>
      </View>
      <Amounts options={optionsUsd} value={amountUsd} onPick={setAmountUsd} />
      <Problem>{buy.message}</Problem>
      <View className="gap-3">
        <Submit
          label={`Pay ${formatAiApiLimit(amountUsd)}`}
          busy={buy.isPending}
          disabled={!isEmail(email)}
          onPress={() => buy.mutate(undefined)}
        />
        <Text className="text-center text-[13px] leading-[18px] text-white/50">
          You pay once, on Stripe’s secure page.
        </Text>
      </View>
    </>
  );
};

/** An email, an amount, and on to Stripe. */
export const AiKeyBuySheet = ({
  isOpen,
  onOpenChange,
  optionsUsd,
  inviteOnly,
}: SheetProps & { inviteOnly: boolean }) => (
  <Sheet
    title="Get your API key"
    contentKey="ai-key-buy"
    isOpen={isOpen}
    onOpenChange={onOpenChange}
  >
    <BuyKeyForm optionsUsd={optionsUsd} inviteOnly={inviteOnly} />
  </Sheet>
);

const ManageKeyForm = ({ optionsUsd }: Pick<SheetProps, 'optionsUsd'>) => {
  const [key, setKey] = useState('');
  const [amountUsd, setAmountUsd] = useAmount(optionsUsd);
  const [email, setEmail] = useState('');
  const typed = key.trim();

  const balance = useAction(() => fetchAiKeyBalance(typed));
  const add = useAction(async () => {
    const { url } = await addAiKeyCredits(typed, amountUsd);
    track(TRACKING_EVENTS.AI_KEY_CHECKOUT_OPENED, { amount_usd: amountUsd, new_key: false });
    return leaveFor(url);
  });
  const link = useAction(async () => {
    track(TRACKING_EVENTS.AI_KEY_LINK_REQUESTED);
    return sendAiKeyLink(email.trim());
  });

  return (
    <>
      <View className="gap-3">
        <Text className="pr-10 text-[20px] font-semibold text-white">Manage your key</Text>
        <Text className="text-[14px] leading-5 text-white/60">
          Paste your key to check its credits or add more.
        </Text>
      </View>
      <View className="gap-2">
        <Text className="text-[13px] text-white/55">API key</Text>
        <ReplayMask>
          <SheetTextInput
            value={key}
            onChangeText={text => {
              setKey(text);
              balance.reset();
            }}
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
        {balance.data ? (
          <Text accessibilityLiveRegion="polite" className="text-[15px] font-medium text-brand">
            {formatAiApiUsd(Math.max(0, balance.data.balanceUsd))} left
          </Text>
        ) : null}
      </View>
      {optionsUsd.length ? (
        <Amounts options={optionsUsd} value={amountUsd} onPick={setAmountUsd} />
      ) : null}
      <Problem>{balance.message ?? add.message}</Problem>
      <View className="gap-3">
        {optionsUsd.length ? (
          <Submit
            label={`Add ${formatAiApiLimit(amountUsd)}`}
            busy={add.isPending}
            disabled={!typed}
            onPress={() => add.mutate(undefined)}
          />
        ) : null}
        <Submit
          secondary
          label="Check balance"
          busy={balance.isPending}
          disabled={!typed}
          onPress={() => balance.mutate(undefined)}
        />
      </View>

      <View className="gap-3 border-t border-white/[0.08] pt-5">
        <Text className="text-[16px] font-semibold text-white">Lost your key?</Text>
        {link.data ? (
          <Text accessibilityLiveRegion="polite" className="text-[14px] leading-5 text-white/70">
            If {email.trim()} has a key, a link to replace it is on its way. It works for 30
            minutes.
          </Text>
        ) : (
          <>
            <Text className="text-[14px] leading-5 text-white/60">
              Enter the email you paid with. We’ll send a link to a new key with your remaining
              credits.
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
          </>
        )}
      </View>
    </>
  );
};

/** For someone who has a key: its balance, more credits, or a new key if it is lost. */
export const AiKeyManageSheet = ({ isOpen, onOpenChange, optionsUsd }: SheetProps) => (
  <Sheet
    title="Manage your key"
    contentKey="ai-key-manage"
    isOpen={isOpen}
    onOpenChange={onOpenChange}
  >
    <ManageKeyForm optionsUsd={optionsUsd} />
  </Sheet>
);
