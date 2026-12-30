import { type ReactNode, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, type TextStyle, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import {
  ArrowUpRight,
  BookOpen,
  CodeXml,
  House,
  KeyRound,
  LifeBuoy,
  LogOut,
  MessageCircle,
  PanelLeft,
  ReceiptText,
  Search,
  Settings,
  SquarePen,
  Tag,
  User,
  X,
} from 'lucide-react-native';

import { AI_API_DOCS_URL } from '@/components/AiApi/aiApiLinks';
import {
  AI_API_BRAND,
  AI_API_DANGER,
  AI_API_ICON_STROKE,
} from '@/components/AiApi/AiApiPrimitives';
import { PLACEHOLDER } from '@/components/AiApi/AiKeySheets';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { type AiChat, groupAiChats, searchAiChats } from '@/lib/aiChat';
import { getAsset } from '@/lib/assets';
import { cn } from '@/lib/utils';

import { webLink, WorkspaceIconButton } from './AiWorkspaceParts';

export type AiWorkspacePage = 'overview' | 'keys' | 'usage' | 'chat';

const SUPPORT = 'mailto:support@solid.xyz';
/** The price list is on the landing page. */
const PRICES = `${String(path.AI_KEY_FIRST)}?section=models`;

const ICON = { size: 18, color: 'white', strokeWidth: AI_API_ICON_STROKE } as const;

const Item = ({
  icon,
  label,
  selected = false,
  href,
  onPress,
}: {
  icon?: ReactNode;
  label: string;
  selected?: boolean;
  /** Opens outside the workspace, instead of `onPress`. */
  href?: string;
  onPress?: () => void;
}) => (
  <Pressable
    {...(href
      ? webLink(href)
      : { accessibilityRole: 'button', accessibilityState: { selected }, onPress })}
    className={cn(
      'min-h-[44px] flex-row items-center gap-3 rounded-xl px-3 active:opacity-70 web:hover:bg-white/5',
      selected && 'bg-white/[0.08]',
    )}
  >
    {icon ? <View style={{ opacity: selected ? 1 : 0.7 }}>{icon}</View> : null}
    <Text
      numberOfLines={1}
      className="flex-1 text-[15px] font-medium"
      style={{ color: selected ? '#FFFFFF' : 'rgba(255,255,255,0.7)' }}
    >
      {label}
    </Text>
    {href ? <ArrowUpRight size={14} color="white" opacity={0.4} /> : null}
  </Pressable>
);

/** Chat or API: the workspace's two halves. */
export const WorkspaceTabs = ({
  page,
  plain = false,
  onNavigate,
}: {
  page: AiWorkspacePage;
  /** Without icons, for a phone's narrow header. */
  plain?: boolean;
  onNavigate: (href: Href) => void;
}) => (
  <View className="flex-row rounded-full bg-[#262626] p-1">
    {(
      [
        ['Chat', MessageCircle, path.AI_KEY_CHAT, page === 'chat'],
        ['API', CodeXml, path.AI_KEY_DASHBOARD, page !== 'chat'],
      ] as const
    ).map(([label, Icon, href, selected]) => (
      <Pressable
        key={label}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => onNavigate(href)}
        className="h-9 flex-1 flex-row items-center justify-center gap-2 rounded-full px-4 active:opacity-80"
        style={{ backgroundColor: selected ? '#FFFFFF' : 'transparent' }}
      >
        {plain ? null : (
          <Icon size={16} color={selected ? 'black' : 'rgba(255,255,255,0.7)'} strokeWidth={1.75} />
        )}
        <Text
          className="text-[14px]"
          style={{
            color: selected ? '#000000' : 'rgba(255,255,255,0.7)',
            fontFamily: selected ? 'MonaSans_600SemiBold' : 'MonaSans_500Medium',
          }}
        >
          {label}
        </Text>
      </Pressable>
    ))}
  </View>
);

const MenuItem = ({
  icon,
  label,
  hint,
  danger = false,
  onPress,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  danger?: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    className="min-h-[44px] flex-row items-center gap-3 rounded-[14px] px-3 py-2 active:opacity-70 web:hover:bg-white/5"
  >
    {icon}
    <View className="flex-1 gap-0.5">
      <Text className="text-[14px] font-medium" style={{ color: danger ? AI_API_DANGER : '#FFF' }}>
        {label}
      </Text>
      {hint ? <Text className="text-[12px] text-white/55">{hint}</Text> : null}
    </View>
  </Pressable>
);

/**
 * Who the browser's key belongs to. `guest` is a key made before one had to log
 * in: only this browser has it. `card` is one too, but paid for on Stripe,
 * which gave us an email to send a new key to.
 */
export type AiWorkspaceOwner = 'account' | 'card' | 'guest';

const OWNERS: Record<AiWorkspaceOwner, { row: string; menu: string }> = {
  account: {
    row: 'Solid account',
    menu: 'Your keys, balance and payments are saved to this account.',
  },
  card: {
    row: 'Key saved in this browser',
    menu: 'This browser remembers your key. If you lose it, we can email you a link to a new one.',
  },
  guest: {
    row: 'Saved in this browser only',
    menu: 'Only this browser has your key. Log in with your email to keep it.',
  },
};

/** What the browser's key opens, and letting go of it. */
const AccountMenu = ({
  owner,
  email,
  onLogIn,
  onAddKey,
  onFind,
  onLogOut,
}: {
  owner: AiWorkspaceOwner;
  email: string | null;
  onLogIn: () => void;
  onAddKey: () => void;
  onFind: () => void;
  onLogOut: () => void;
}) => (
  <Animated.View entering={FadeInDown.duration(160)}>
    <View
      className="gap-1 rounded-3xl border border-white/10 bg-[#222222] p-2.5"
      style={{ boxShadow: '0 16px 40px rgba(0,0,0,0.5)' }}
    >
      <View className="gap-1 px-3 pb-3 pt-2">
        <Text className="text-[16px] font-semibold text-white" numberOfLines={1}>
          {email ?? 'You’re a guest'}
        </Text>
        <Text className="text-[13px] leading-[19px] text-white/60">{OWNERS[owner].menu}</Text>
      </View>
      <View className="h-px bg-white/[0.08]" />
      {owner === 'account' ? (
        <MenuItem
          icon={<KeyRound {...ICON} />}
          label="Add a key you already have"
          hint="Made before you had an account"
          onPress={onAddKey}
        />
      ) : (
        <>
          {owner === 'guest' ? (
            <MenuItem
              icon={<User {...ICON} />}
              label="Log in with your email"
              hint="Your key and chats stay as they are"
              onPress={onLogIn}
            />
          ) : null}
          <MenuItem
            icon={<KeyRound {...ICON} />}
            label="Use another key"
            hint="Paste it, or get a link by email"
            onPress={onFind}
          />
        </>
      )}
      <View className="h-px bg-white/[0.08]" />
      <MenuItem
        danger
        icon={<LogOut {...ICON} color={AI_API_DANGER} />}
        label={owner === 'account' ? 'Log out' : 'Remove key from this browser'}
        onPress={onLogOut}
      />
    </View>
  </Animated.View>
);

const SEARCH: TextStyle = {
  flex: 1,
  padding: 0,
  color: '#FFFFFF',
  fontSize: 15,
  fontFamily: 'MonaSans_500Medium',
  ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}),
};

/** The chats kept in this browser, by when they were last used. */
const Chats = ({
  chats,
  chatId,
  onNewChat,
  onChat,
}: {
  chats: AiChat[];
  chatId: string | null;
  onNewChat: () => void;
  onChat: (id: string) => void;
}) => {
  /** Null while nothing is searched for. */
  const [query, setQuery] = useState<string | null>(null);
  const found = searchAiChats(chats, query ?? '');
  return (
    <>
      <Item
        icon={<SquarePen {...ICON} />}
        label="New chat"
        selected={chatId === null}
        onPress={onNewChat}
      />
      {query === null ? (
        <Item icon={<Search {...ICON} />} label="Search chats" onPress={() => setQuery('')} />
      ) : (
        <View className="min-h-[44px] flex-row items-center gap-3 rounded-xl bg-white/[0.08] pl-3 pr-1">
          <Search {...ICON} opacity={0.7} />
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Search chats"
            placeholderTextColor={PLACEHOLDER}
            accessibilityLabel="Search chats"
            autoCorrect={false}
            selectionColor={AI_API_BRAND}
            style={SEARCH}
            onKeyPress={event => {
              if (event.nativeEvent.key === 'Escape') setQuery(null);
            }}
          />
          <WorkspaceIconButton bare label="Close the search" onPress={() => setQuery(null)}>
            <X size={16} color="white" opacity={0.6} />
          </WorkspaceIconButton>
        </View>
      )}
      {groupAiChats(found).map(({ label, chats: group }) => (
        <View key={label} className="gap-1">
          <Text className="px-3 pb-1 pt-4 text-[12px] font-medium text-white/50">{label}</Text>
          {group.map(chat => (
            <Item
              key={chat.id}
              label={chat.title}
              selected={chat.id === chatId}
              onPress={() => onChat(chat.id)}
            />
          ))}
        </View>
      ))}
      {query?.trim() && !found.length ? (
        <Text className="px-3 py-4 text-[14px] text-white/60">No chat with those words.</Text>
      ) : null}
    </>
  );
};

const AiWorkspaceSidebar = ({
  page,
  balance,
  owner,
  email,
  chats,
  chatId,
  menuOpen,
  onMenu,
  onNavigate,
  onNewChat,
  onChat,
  onTopUp,
  onLogIn,
  onAddKey,
  onFind,
  onLogOut,
  onCollapse,
}: {
  page: AiWorkspacePage;
  balance: string;
  /** Null until it is known. */
  owner: AiWorkspaceOwner | null;
  email: string | null;
  chats: AiChat[];
  chatId: string | null;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  onNavigate: (href: Href) => void;
  onNewChat: () => void;
  onChat: (id: string) => void;
  onTopUp: () => void;
  onLogIn: () => void;
  onAddKey: () => void;
  onFind: () => void;
  onLogOut: () => void;
  onCollapse: () => void;
}) => (
  <View className="h-full w-full gap-4 bg-[#181818] px-3 pb-4 pt-4">
    <View className="flex-row items-center justify-between pl-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Solid AI home"
        onPress={() => router.push(path.AI_KEY_FIRST)}
        className="flex-row items-center gap-1.5"
      >
        <Image
          source={getAsset('images/ai-api/page/solid-mark.svg')}
          style={{ width: 20, height: 22 }}
          contentFit="contain"
        />
        <Image
          source={getAsset('images/ai-api/page/solid-word.svg')}
          style={{ width: 58, height: 23 }}
          contentFit="contain"
        />
      </Pressable>
      <WorkspaceIconButton bare label="Hide the menu" onPress={onCollapse}>
        <PanelLeft size={18} color="white" opacity={0.5} strokeWidth={AI_API_ICON_STROKE} />
      </WorkspaceIconButton>
    </View>
    <WorkspaceTabs page={page} onNavigate={onNavigate} />

    <ScrollView className="flex-1" contentContainerClassName="gap-1">
      {page === 'chat' ? (
        <Chats chats={chats} chatId={chatId} onNewChat={onNewChat} onChat={onChat} />
      ) : (
        <>
          <Item
            icon={<House {...ICON} />}
            label="Overview"
            selected={page === 'overview'}
            onPress={() => onNavigate(path.AI_KEY_DASHBOARD)}
          />
          <Item
            icon={<KeyRound {...ICON} />}
            label="API keys"
            selected={page === 'keys'}
            onPress={() => onNavigate(path.AI_KEY_KEYS)}
          />
          <Item
            icon={<ReceiptText {...ICON} />}
            label="Usage and payments"
            selected={page === 'usage'}
            onPress={() => onNavigate(path.AI_KEY_USAGE)}
          />
          <Item icon={<BookOpen {...ICON} />} label="Docs" href={AI_API_DOCS_URL} />
          <Item icon={<LifeBuoy {...ICON} />} label="Ask support" href={SUPPORT} />
        </>
      )}
    </ScrollView>

    <Item icon={<Tag {...ICON} />} label="Models and prices" href={PRICES} />
    <View className="flex-row items-center gap-3 rounded-twice bg-[#222222] py-3.5 pl-4 pr-3.5">
      <View className="flex-1">
        <Text className="text-[13px] text-white/60">Balance</Text>
        <Text className="text-[24px] font-semibold leading-[30px] text-white" numberOfLines={1}>
          {balance}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onTopUp}
        className="h-10 justify-center rounded-full bg-brand px-4 active:opacity-80"
      >
        <Text className="text-[14px] font-bold text-[#0F120F]">Top up</Text>
      </Pressable>
    </View>
    {/* Drawn above its button, but after it for the keyboard. */}
    <View className="flex-col-reverse gap-4">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Your account"
        accessibilityState={{ expanded: menuOpen, disabled: !owner }}
        disabled={!owner}
        onPress={() => onMenu(!menuOpen)}
        className="flex-row items-center gap-2.5 rounded-xl px-1 py-1 active:opacity-70 web:hover:bg-white/5"
      >
        <View className="h-9 w-9 items-center justify-center rounded-full bg-white/[0.08]">
          <User {...ICON} />
        </View>
        <View className="flex-1">
          <Text className="text-[14px] font-medium text-white" numberOfLines={1}>
            {email ?? (owner ? 'Guest' : '—')}
          </Text>
          <Text className="text-[12px] text-white/55" numberOfLines={1}>
            {owner ? OWNERS[owner].row : 'Loading…'}
          </Text>
        </View>
        <Settings {...ICON} opacity={0.5} />
      </Pressable>
      {menuOpen && owner ? (
        <AccountMenu
          owner={owner}
          email={email}
          onLogIn={onLogIn}
          onAddKey={onAddKey}
          onFind={onFind}
          onLogOut={onLogOut}
        />
      ) : null}
    </View>
  </View>
);

export default AiWorkspaceSidebar;
