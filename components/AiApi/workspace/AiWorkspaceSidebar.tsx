import { type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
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
  Settings,
  SquarePen,
  Tag,
  User,
} from 'lucide-react-native';

import { AI_API_DANGER, AI_API_ICON_STROKE } from '@/components/AiApi/AiApiPrimitives';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { type AiChat } from '@/lib/aiChat';
import { getAsset } from '@/lib/assets';
import { cn } from '@/lib/utils';

import { WorkspaceIconButton } from './AiWorkspaceParts';

export type AiWorkspacePage = 'overview' | 'keys' | 'usage' | 'chat';

const DOCS = 'https://support.solid.xyz/';
const SUPPORT = 'mailto:support@solid.xyz';
const open = (url: string) => void Linking.openURL(url).catch(() => undefined);
/** In a tab of its own: the price list is on the landing page. */
const openPrices = () =>
  open(`${window.location.origin}${String(path.AI_KEY_FIRST)}?section=models`);

const ICON = { size: 18, color: 'white', strokeWidth: AI_API_ICON_STROKE } as const;

const Item = ({
  icon,
  label,
  selected = false,
  external = false,
  onPress,
}: {
  icon?: ReactNode;
  label: string;
  selected?: boolean;
  external?: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole={external ? 'link' : 'button'}
    accessibilityState={{ selected }}
    onPress={onPress}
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
    {external ? <ArrowUpRight size={14} color="white" opacity={0.4} /> : null}
  </Pressable>
);

/** Chat or API: the workspace's two halves. */
export const WorkspaceTabs = ({
  page,
  onNavigate,
}: {
  page: AiWorkspacePage;
  onNavigate: (href: Href) => void;
}) => (
  <View accessibilityRole="tablist" className="flex-row rounded-full bg-[#262626] p-1">
    {(
      [
        ['Chat', MessageCircle, path.AI_KEY_CHAT, page === 'chat'],
        ['API', CodeXml, path.AI_KEY_DASHBOARD, page !== 'chat'],
      ] as const
    ).map(([label, Icon, href, selected]) => (
      <Pressable
        key={label}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        onPress={() => onNavigate(href)}
        className="h-9 flex-1 flex-row items-center justify-center gap-2 rounded-full px-4 active:opacity-80"
        style={{ backgroundColor: selected ? '#FFFFFF' : 'transparent' }}
      >
        <Icon size={16} color={selected ? 'black' : 'rgba(255,255,255,0.7)'} strokeWidth={1.75} />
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
    accessibilityRole="menuitem"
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

/** What the browser's key opens, and letting go of it. */
const AccountMenu = ({
  email,
  onFind,
  onRemove,
}: {
  email: string | null;
  onFind: () => void;
  onRemove: () => void;
}) => (
  <View
    accessibilityRole="menu"
    className="gap-1 rounded-3xl border border-white/10 bg-[#222222] p-2.5"
  >
    <View className="gap-1 px-3 pb-3 pt-2">
      <Text className="text-[16px] font-semibold text-white" numberOfLines={1}>
        {email ?? 'You’re a guest'}
      </Text>
      <Text className="text-[13px] leading-[19px] text-white/60">
        {email
          ? 'This browser remembers your key. If you lose it, we can email you a link to a new one.'
          : 'This browser remembers your key. After your first top up, you can also get back in by email.'}
      </Text>
    </View>
    <View className="h-px bg-white/[0.08]" />
    <MenuItem
      icon={<KeyRound {...ICON} />}
      label="Use another key"
      hint="Paste it, or get a link by email"
      onPress={onFind}
    />
    <View className="h-px bg-white/[0.08]" />
    <MenuItem
      danger
      icon={<LogOut {...ICON} color={AI_API_DANGER} />}
      label="Remove key from this browser"
      onPress={onRemove}
    />
  </View>
);

const AiWorkspaceSidebar = ({
  page,
  balance,
  email,
  chats,
  chatId,
  menuOpen,
  onMenu,
  onNavigate,
  onNewChat,
  onChat,
  onTopUp,
  onFind,
  onRemove,
  onCollapse,
}: {
  page: AiWorkspacePage;
  balance: string;
  email: string | null;
  chats: AiChat[];
  chatId: string | null;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  onNavigate: (href: Href) => void;
  onNewChat: () => void;
  onChat: (id: string) => void;
  onTopUp: () => void;
  onFind: () => void;
  onRemove: () => void;
  onCollapse: () => void;
}) => (
  <View className="h-full w-full gap-4 bg-[#181818] px-3 pb-4 pt-4">
    <View className="flex-row items-center justify-between pl-2">
      <Pressable
        accessibilityRole="link"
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

    <ScrollView className="flex-1" contentContainerClassName="gap-1" accessibilityRole="menu">
      {page === 'chat' ? (
        <>
          <Item
            icon={<SquarePen {...ICON} />}
            label="New chat"
            selected={chatId === null}
            onPress={onNewChat}
          />
          {chats.length ? (
            <Text className="px-3 pb-1 pt-4 text-[12px] font-medium text-white/50">Your chats</Text>
          ) : null}
          {chats.map(chat => (
            <Item
              key={chat.id}
              label={chat.title}
              selected={chat.id === chatId}
              onPress={() => onChat(chat.id)}
            />
          ))}
        </>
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
          <Item external icon={<BookOpen {...ICON} />} label="Docs" onPress={() => open(DOCS)} />
          <Item
            external
            icon={<LifeBuoy {...ICON} />}
            label="Ask support"
            onPress={() => open(SUPPORT)}
          />
        </>
      )}
    </ScrollView>

    <Item external icon={<Tag {...ICON} />} label="Models and prices" onPress={openPrices} />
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
    {menuOpen ? <AccountMenu email={email} onFind={onFind} onRemove={onRemove} /> : null}
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Your key and account"
      accessibilityState={{ expanded: menuOpen }}
      onPress={() => onMenu(!menuOpen)}
      className="flex-row items-center gap-2.5 rounded-xl px-1 py-1 active:opacity-70 web:hover:bg-white/5"
    >
      <View className="h-9 w-9 items-center justify-center rounded-full bg-white/[0.08]">
        <User {...ICON} />
      </View>
      <View className="flex-1">
        <Text className="text-[14px] font-medium text-white" numberOfLines={1}>
          {email ?? 'Guest'}
        </Text>
        <Text className="text-[12px] text-white/55" numberOfLines={1}>
          {email ? 'Key saved in this browser' : 'Saved in this browser only'}
        </Text>
      </View>
      <Settings {...ICON} opacity={0.5} />
    </Pressable>
  </View>
);

export default AiWorkspaceSidebar;
