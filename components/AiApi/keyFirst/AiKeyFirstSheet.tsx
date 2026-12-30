import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { AI_API_BRAND, AiApiCopyField } from '@/components/AiApi/AiApiPrimitives';
import {
  INPUT_STYLE,
  isEmail,
  PLACEHOLDER,
  Problem,
  Sheet,
  Submit,
  useAction,
} from '@/components/AiApi/AiKeySheets';
import SheetTextInput from '@/components/Card/NewCardDetails/SpendMode/SheetTextInput';
import ReplayMask from '@/components/Support/ReplayMask';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { clearAiChats } from '@/lib/aiChat';
import { getBrowserAiKey, setBrowserAiKey } from '@/lib/aiKeyBrowser';
import { track } from '@/lib/analytics';
import { addExistingAiKey, fetchAiKeyOverview, sendAiKeyLink } from '@/lib/api/ai-key';

import { aiKeyOverviewQuery, useAiKeyOverview } from './useAiKeyOverview';

const PAGE = 'ai-api-3';

export type AiKeyFirstView = 'find' | 'add-key' | 'log-out';

type Props = {
  view: AiKeyFirstView | null;
  onView: (view: AiKeyFirstView | null) => void;
  secret: string | null;
  onDashboard: () => void;
};

const Heading = ({ title, body }: { title: string; body: string }) => (
  <View className="gap-3">
    <Text accessibilityRole="header" className="pr-10 text-[20px] font-semibold text-white">
      {title}
    </Text>
    <Text className="text-[14px] leading-5 text-white/60">{body}</Text>
  </View>
);

const KeyInput = ({ value, onChange }: { value: string; onChange: (text: string) => void }) => (
  <ReplayMask>
    <SheetTextInput
      value={value}
      onChangeText={onChange}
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
);

/** A key from another device, or a link to a new one. */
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
          body={`If a key was bought with ${email.trim()}, a link to a new one is on its way. It works for 30 minutes. If you have an account, log in with your email instead.`}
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
      <KeyInput value={key} onChange={setKey} />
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
          If you have an account, log in with your email: your keys are there. If you bought a key
          without one, enter the email you paid with. We’ll send a link to a new key with your
          balance, and your old keys stop working when you use it.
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

/** A key from before the account, which takes the place of the one it started with. */
const AddKey = ({ secret, onView }: Pick<Props, 'onView'> & { secret: string }) => {
  const queries = useQueryClient();
  const { data } = useAiKeyOverview(secret);
  const email = data?.email ?? null;
  const [key, setKey] = useState('');
  const typed = key.trim();
  const add = useAction(async () => {
    await addExistingAiKey(secret, typed);
    track(TRACKING_EVENTS.AI_KEY_ADDED_TO_ACCOUNT);
    // The page then changes in place, instead of loading again.
    await queries
      .fetchQuery({ ...aiKeyOverviewQuery(typed), staleTime: 0, retry: 1 })
      .catch(() => undefined);
    // Logged out meanwhile, here or in another tab: it must stay that way.
    if (getBrowserAiKey() !== secret) return;
    setBrowserAiKey(typed);
    onView(null);
  });
  const link = useAction(async () => {
    track(TRACKING_EVENTS.AI_KEY_LINK_REQUESTED);
    return sendAiKeyLink(email!, PAGE);
  });
  return (
    <>
      <Heading
        title="Add a key you already have"
        body="It becomes your account’s key, with its balance and payments, and keeps working in your apps. The key you have here now stops working."
      />
      <KeyInput value={key} onChange={setKey} />
      <Problem>{add.message}</Problem>
      <Submit
        label="Add key"
        busy={add.isPending}
        disabled={!typed}
        onPress={() => add.mutate(undefined)}
      />
      {email ? (
        <View className="gap-3 border-t border-white/[0.08] pt-5">
          <Text className="text-[16px] font-semibold text-white">Lost it?</Text>
          <Text accessibilityLiveRegion="polite" className="text-[14px] leading-5 text-white/60">
            {link.data
              ? `If a key was bought with ${email}, a link to a new one is on its way. It works for 30 minutes.`
              : `If you bought it with ${email}, we can send a link to a new key with its balance. The old one stops working when you use the link.`}
          </Text>
          <Problem>{link.message}</Problem>
          {link.data ? null : (
            <Submit
              secondary
              label="Email me a link"
              busy={link.isPending}
              disabled={false}
              onPress={() => link.mutate(undefined)}
            />
          )}
        </View>
      ) : null}
    </>
  );
};

/** Holding the key is being signed in, so leaving means letting go of it. */
const LogOut = ({ secret, onView }: Pick<Props, 'onView'> & { secret: string }) => {
  const { data } = useAiKeyOverview(secret);
  const queries = useQueryClient();
  const loggedIn = !!data?.loggedIn && !!data.email;
  let body =
    'Your chats here are deleted. This key isn’t saved to an account, so we can’t send it to you again. Copy it first if you want to keep it.';
  if (loggedIn) {
    body = `Your keys and balance stay in your account: log in with ${data.email} to come back. Your chats are only in this browser, so they are deleted.`;
  } else if (data?.email) {
    body = `Your chats here are deleted. The key keeps working: to come back, paste it or get a link at ${data.email}.`;
  }
  return (
    <>
      <Heading title={loggedIn ? 'Log out?' : 'Remove your key from this browser?'} body={body} />
      {loggedIn ? null : (
        <ReplayMask>
          <View className="rounded-twice bg-[#262626] p-4">
            <AiApiCopyField label="API key" value={secret} />
          </View>
        </ReplayMask>
      )}
      <View className="gap-3">
        <Submit
          label={loggedIn ? 'Log out' : 'Remove key'}
          busy={false}
          disabled={false}
          onPress={() => {
            track(TRACKING_EVENTS.AI_KEY_LOGGED_OUT);
            onView(null);
            clearAiChats();
            // The workspace leaves by itself once the browser has no key.
            setBrowserAiKey(null);
            queries.removeQueries({ queryKey: ['ai-key-overview'] });
          }}
        />
        <Submit
          secondary
          label={loggedIn ? 'Stay logged in' : 'Keep it'}
          busy={false}
          disabled={false}
          onPress={() => onView(null)}
        />
      </View>
    </>
  );
};

const TITLES: Record<AiKeyFirstView, string> = {
  find: 'Welcome back',
  'add-key': 'Add a key',
  'log-out': 'Log out',
};

/** What `/ai-api-3` asks about a key over the page, one sheet at a time. */
const AiKeyFirstSheet = ({ view, onView, secret, onDashboard }: Props) => {
  // The last step stays drawn while the sheet slides away.
  const [shown, setShown] = useState(view);
  if (view && view !== shown) setShown(view);

  let body: ReactNode = null;
  if (shown === 'find') body = <Find onDashboard={onDashboard} />;
  else if (secret && shown === 'add-key') body = <AddKey secret={secret} onView={onView} />;
  else if (secret && shown === 'log-out') body = <LogOut secret={secret} onView={onView} />;

  return (
    <Sheet
      title={TITLES[shown ?? 'find']}
      contentKey={`ai-key-first-${shown}`}
      isOpen={!!view}
      onOpenChange={open => {
        if (!open) onView(null);
      }}
    >
      {body}
    </Sheet>
  );
};

export default AiKeyFirstSheet;
