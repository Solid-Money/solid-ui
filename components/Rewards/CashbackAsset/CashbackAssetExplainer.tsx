import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Text } from '@/components/ui/text';
import { useDimension } from '@/hooks/useDimension';
import { formatPercent, formatRewardUsd } from '@/lib/cashbackAsset';
import { cn } from '@/lib/utils';

import type {
  AvailableCashbackAssetState,
  CashbackAssetRewardSource,
} from '@/lib/types/cashback-asset';

/**
 * The point for rewards always paid in FUSE, whatever the user picks
 * (referral rewards, AI API cashback), named as they arrive (`token`: soFUSE
 * once FUSE pays its yield version); null when there are none.
 */
function fuseOnlyPoint(
  sources: CashbackAssetRewardSource[] | undefined,
  token: string,
): { title: string; description: string } | null {
  const referral = sources?.includes('referral') ?? false;
  const aiApi = sources?.includes('ai_api_cashback') ?? false;
  if (!referral && !aiApi) return null;
  return {
    title:
      referral && aiApi
        ? `Referral and AI API rewards are in ${token}`
        : referral
          ? `Referral rewards are in ${token}`
          : `AI API cashback is in ${token}`,
    description: `Always paid in full in ${token}, whatever you pick, and claimed in Rewards. Your pick is for card cashback.`,
  };
}

export default function CashbackAssetExplainer({
  rules,
  fuseToken = 'FUSE',
  hasChangeLimit,
  doneLabel,
}: {
  rules: AvailableCashbackAssetState['rules'];
  /** What rewards paid in FUSE arrive as: soFUSE once FUSE pays its yield version. */
  fuseToken?: string;
  hasChangeLimit: boolean;
  doneLabel: string;
}) {
  const { isScreenMedium } = useDimension();
  const { height, width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const fullCashback = formatRewardUsd(rules.exampleUsd);
  const otherShare = 1 - rules.fuseShare;
  const payouts = [
    { label: 'You earn in cashback', amount: fullCashback },
    { label: 'Paid in FUSE', amount: fullCashback, highlighted: true },
    { label: 'Paid in any other asset', amount: formatRewardUsd(rules.exampleUsd * otherShare) },
  ];
  const fuseOnly = fuseOnlyPoint(rules.fuseOnlySources, fuseToken);
  const points = [
    { title: 'FUSE pays 100%', description: 'Pick FUSE and you keep all of your cashback.' },
    {
      title: `Other assets pay ${formatPercent(otherShare)}`,
      description:
        rules.fuseShare > 0
          ? `The other ${formatPercent(rules.fuseShare)} buys FUSE, which pays the rewards for inviting friends.`
          : 'You keep all of your cashback in your chosen asset.',
    },
    {
      title: 'It earns until you claim',
      description:
        'Cashback arrives in its yield version, like soUSD, and you claim it in Rewards.',
    },
    ...(fuseOnly ? [fuseOnly] : []),
    {
      title: hasChangeLimit ? 'Change your cashback asset' : 'Change anytime',
      description: 'A new pick applies to future cashback only.',
    },
  ];

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Pressable
          accessibilityRole="button"
          className="self-center rounded-sm px-1 pt-2 active:opacity-70 web:focus-visible:ring-2 web:focus-visible:ring-white"
          hitSlop={8}
        >
          <Text
            className="text-sm leading-5 text-white/[0.85] underline web:underline-offset-4"
            style={styles.medium}
          >
            How it works
          </Text>
        </Pressable>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        webPresentation="bottom-sheet"
        nativePresentation="bottom-sheet"
        overlayClassName="web:fixed web:backdrop-blur-none"
        aria-describedby={undefined}
        className={cn(
          'max-w-none gap-[18px] overflow-hidden border border-white/10 bg-[#1C1C1C] px-0 pb-0',
          isScreenMedium ? 'rounded-[24px] pt-7' : 'rounded-b-none rounded-t-[40px] pt-[18px]',
        )}
        style={{
          width: isScreenMedium ? 440 : Math.min(width, 480),
          maxHeight: height - insets.top - 12,
        }}
      >
        {!isScreenMedium ? (
          <View className="h-[5px] w-[73px] shrink-0 self-center rounded-full bg-white/20" />
        ) : null}
        <ScrollView
          className="min-h-0 grow-0"
          contentContainerStyle={[
            styles.content,
            { paddingBottom: isScreenMedium ? 28 : Math.max(36, insets.bottom + 12) },
          ]}
        >
          <DialogTitle
            className="native:text-[28px] native:leading-[39px] text-center text-[28px] leading-[39px] tracking-normal text-white"
            style={styles.semibold}
          >
            How it works
          </DialogTitle>
          <View className="overflow-hidden rounded-[20px] border border-white/10 bg-white/[0.06] py-1.5">
            {payouts.map(({ label, amount, highlighted }, index) => (
              <View
                key={label}
                className={cn(
                  'flex-row items-center justify-between gap-3 px-[18px] py-3',
                  index > 0 && 'border-t border-white/[0.08]',
                )}
              >
                <Text className="shrink text-[15px] leading-6 text-white/70">{label}</Text>
                <Text
                  className={cn('text-base leading-6', highlighted ? 'text-brand' : 'text-white')}
                  style={styles.semibold}
                >
                  {amount}
                </Text>
              </View>
            ))}
          </View>
          <View className="gap-4">
            {points.map(({ title, description }, index) => (
              <View key={title} className="flex-row items-start gap-3">
                <View className="size-7 items-center justify-center rounded-full bg-white/10">
                  <Text className="text-[13px] leading-5 text-white/90" style={styles.semibold}>
                    {index + 1}
                  </Text>
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className="text-base leading-[22px] text-white" style={styles.semibold}>
                    {title}
                  </Text>
                  <Text className="text-sm leading-5 text-white/[0.65]">{description}</Text>
                </View>
              </View>
            ))}
          </View>
          <DialogClose asChild>
            <Button className="native:h-auto h-auto min-h-[52px] rounded-full bg-white web:focus-visible:ring-2 web:focus-visible:ring-white">
              <Text className="text-base text-black" style={styles.bold}>
                {doneLabel}
              </Text>
            </Button>
          </DialogClose>
        </ScrollView>
      </DialogContent>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  content: { gap: 18, paddingHorizontal: 28 },
  medium: { fontFamily: 'MonaSans_500Medium' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
  bold: { fontFamily: 'MonaSans_700Bold', fontWeight: 'normal' },
});
