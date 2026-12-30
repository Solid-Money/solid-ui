import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Check, Copy, X } from 'lucide-react-native';

import { AI_API_BRAND, AI_API_DANGER } from '@/components/AiApi/AiApiPrimitives';
import { Text } from '@/components/ui/text';
import { leaveForAiLanding } from '@/lib/aiKeyLanding';
import { cn } from '@/lib/utils';

/** Keys and code. Important, as global.css sets every Text's own font that way on the web. */
export const MONO = '!font-mono';

/**
 * Makes a Pressable a real link, in a tab of its own. Without an address,
 * react-native-web doesn't answer Enter on one that only says it is a link.
 */
export const webLink = (href: string) =>
  ({
    href,
    accessibilityRole: 'link',
    hrefAttrs: href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : undefined,
  }) as { accessibilityRole: 'link' };

/** A `<Redirect>` to the landing page. */
export const ToAiLanding = () => {
  useEffect(leaveForAiLanding, []);
  return null;
};

/** A pill button at the size the workspace's pages use. */
export const WorkspaceButton = ({
  label,
  icon,
  primary = false,
  busy = false,
  className,
  onPress,
}: {
  label: string;
  icon?: ReactNode;
  primary?: boolean;
  busy?: boolean;
  className?: string;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityState={{ busy }}
    disabled={busy}
    onPress={onPress}
    className={cn(
      'min-h-[44px] flex-row items-center justify-center gap-2 rounded-full px-5 active:opacity-80',
      primary ? 'bg-brand web:hover:opacity-90' : 'bg-white/[0.08] web:hover:bg-white/[0.12]',
      className,
    )}
  >
    {busy ? <ActivityIndicator size="small" color={primary ? 'black' : 'white'} /> : icon}
    {/* Inline colour, not a class: see LIMIT_LABEL in AiApiPrimitives.tsx. */}
    <Text className="text-[14px] font-semibold" style={{ color: primary ? '#0F120F' : '#FFFFFF' }}>
      {label}
    </Text>
  </Pressable>
);

/** A round button holding one icon. */
export const WorkspaceIconButton = ({
  label,
  children,
  bare = false,
  onPress,
}: {
  label: string;
  children: ReactNode;
  bare?: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    hitSlop={4}
    className={cn(
      'h-10 w-10 items-center justify-center rounded-full active:opacity-70 web:hover:bg-white/[0.12]',
      !bare && 'bg-white/[0.08]',
    )}
  >
    {children}
  </Pressable>
);

const COPIED_MS = 1600;
const COPY_SIZES = {
  disc: 'h-9 w-9 bg-white/[0.08]',
  large: 'h-11 w-11 bg-white/[0.08]',
  bare: 'h-8 w-8',
};

/** Copy as an icon, turning into a tick for a moment once used, or a cross when it failed. */
export const WorkspaceCopyButton = ({
  text,
  label,
  size = 'disc',
  onCopied,
}: {
  text: string;
  /** What a screen reader calls it. */
  label: string;
  size?: keyof typeof COPY_SIZES;
  onCopied?: () => void;
}) => {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  const reset = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (reset.current) clearTimeout(reset.current);
    },
    [],
  );
  const press = useCallback(async () => {
    const copied = await Clipboard.setStringAsync(text).catch(() => false);
    if (copied) onCopied?.();
    setResult(copied ? 'copied' : 'failed');
    if (reset.current) clearTimeout(reset.current);
    reset.current = setTimeout(() => setResult(null), COPIED_MS);
  }, [text, onCopied]);
  const icon = size === 'bare' ? 14 : size === 'large' ? 18 : 16;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        result === null ? label : result === 'copied' ? 'Copied' : 'Couldn’t copy. Try again'
      }
      onPress={() => void press()}
      hitSlop={6}
      className={cn(
        'items-center justify-center rounded-full active:opacity-70 web:hover:bg-white/[0.14]',
        COPY_SIZES[size],
      )}
    >
      {result === 'copied' ? <Check size={icon} color={AI_API_BRAND} /> : null}
      {result === 'failed' ? <X size={icon} color={AI_API_DANGER} /> : null}
      {result === null ? (
        <Copy size={icon} color="white" opacity={size === 'bare' ? 0.7 : 1} />
      ) : null}
    </Pressable>
  );
};

export const WorkspaceHeading = ({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) => (
  <View className="flex-row flex-wrap items-center justify-between gap-4">
    <View className="min-w-[240px] flex-1 gap-1.5">
      <Text
        accessibilityRole="header"
        className="text-[28px] font-semibold leading-[34px] text-[#faf6f0] md:text-[32px] md:leading-[38px]"
      >
        {title}
      </Text>
      <Text className="text-[15px] leading-[21px] text-[#faf6f0]/60 md:text-[16px]">{body}</Text>
    </View>
    {action}
  </View>
);

/** Rows in one card, with a line between them. */
export const WorkspaceRows = ({ children }: { children: ReactNode }) => (
  <View className="w-full overflow-hidden rounded-twice bg-card">{children}</View>
);

export const WorkspaceLine = () => <View className="h-px bg-white/[0.08]" />;

/** What a list shows instead of rows: that it is loading, empty, or didn't load. */
export const WorkspaceNote = ({
  children,
  onRetry,
}: {
  children: string;
  onRetry?: () => void;
}) => (
  <View className="flex-row flex-wrap items-center gap-3 px-6 py-5">
    <Text className="text-[14px] leading-5 text-white/60">{children}</Text>
    {onRetry ? (
      <Pressable accessibilityRole="button" onPress={onRetry}>
        <Text className="text-[14px] font-semibold text-brand">Try again</Text>
      </Pressable>
    ) : null}
  </View>
);
