import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { Redirect } from 'expo-router';
import { Bot, CreditCard, Users } from 'lucide-react-native';

import PageLayout from '@/components/PageLayout';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCashbackAssetHistory, useCashbackAssetRewards } from '@/hooks/useCashbackAsset';
import { track } from '@/lib/analytics';
import {
  cashbackTxUrl,
  formatHistoryDate,
  formatRewardUsd,
  formatTokenAmount,
  groupCashbackHistory,
} from '@/lib/cashbackAsset';
import { isLocalRewardsPreview } from '@/lib/localRewardsPreview';
import { cn } from '@/lib/utils';

import type {
  CashbackAssetCopy,
  CashbackAssetHistoryFilter,
  CashbackAssetHistoryItem,
} from '@/lib/types/cashback-asset';

const BRAND = '#94F27F';
const AMBER = '#FFD151';

const FILTERS: CashbackAssetHistoryFilter[] = [
  'all',
  'card_cashback',
  'referral',
  'ai_api_cashback',
];

const SOURCE_ICON = {
  card_cashback: CreditCard,
  referral: Users,
  ai_api_cashback: Bot,
} as const;

/**
 * Rewards history (T-506, Eli's design): every reward the user earned, newest
 * first, in month sections, filtered to card cashback, referrals or AI API
 * cashback. Each row says where it came from, when, and where it stands —
 * held until an asset is picked, pending, ready, processing or claimed — with
 * the amount in USD and in the token paid (the asset's name until it is
 * converted). A claimed row opens its transfer.
 */
export default function CashbackRewardsHistoryScreen() {
  const { rewards, data, isLoading, isError, refetch } = useCashbackAssetRewards();

  if (isLoading) {
    return (
      <PageLayout desktopOnly isLoading>
        {null}
      </PageLayout>
    );
  }
  if (isError && !data) {
    return (
      <PageLayout desktopOnly scrollable={false}>
        <Header title="" />
        <View className="flex-1 items-center justify-center gap-4 px-8">
          <Text className="text-center text-base text-white/70">
            Your rewards history could not be loaded.
          </Text>
          <Button variant="secondary" className="rounded-[30px] px-8" onPress={() => refetch()}>
            <Text>Try again</Text>
          </Button>
        </View>
      </PageLayout>
    );
  }
  if (!rewards) return <Redirect href={path.REWARDS} />;

  return (
    <PageLayout desktopOnly scrollable={false}>
      <View className="mx-auto w-full max-w-lg flex-1">
        <Header title={rewards.copy.historyTitle} />
        {isLocalRewardsPreview && (
          <Text className="mb-4 text-center text-sm text-white/60">Preview data</Text>
        )}
        <History copy={rewards.copy} />
      </View>
    </PageLayout>
  );
}

function Header({ title }: { title: string }) {
  return (
    <View className="min-h-[64px] flex-row items-center px-4">
      <BackButton variant="header" fallbackHref={path.CASHBACK_REWARDS as string} />
      <Text
        className="flex-1 pr-11 text-center text-[17px] font-semibold leading-6 text-white"
        style={styles.semibold}
        numberOfLines={1}
        accessibilityRole="header"
      >
        {title}
      </Text>
    </View>
  );
}

function History({ copy }: { copy: CashbackAssetCopy }) {
  const [filter, setFilter] = useState<CashbackAssetHistoryFilter>('all');
  const history = useCashbackAssetHistory(filter);
  const tracked = useRef<Set<CashbackAssetHistoryFilter>>(new Set());

  useEffect(() => {
    if (isLocalRewardsPreview || tracked.current.has(filter)) return;
    tracked.current.add(filter);
    track(TRACKING_EVENTS.CASHBACK_ASSET_HISTORY_VIEWED, { filter });
  }, [filter]);

  const sections = useMemo(() => {
    const entries = history.data?.pages.flatMap(page => page.entries) ?? [];
    return groupCashbackHistory(entries).map(section => ({ ...section, data: section.entries }));
  }, [history.data]);

  const filterLabel: Record<CashbackAssetHistoryFilter, string | undefined> = {
    all: copy.filterAll,
    card_cashback: copy.filterCard,
    referral: copy.filterReferral,
    // Absent from a server older than AI API cashback in rewards: no pill then.
    ai_api_cashback: copy.filterAiApi,
  };
  const filters = FILTERS.filter(entry => !!filterLabel[entry]);

  return (
    <View className="flex-1">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="max-h-14 flex-grow-0"
        contentContainerClassName="gap-2 px-4 pb-3"
      >
        {filters.map(entry => {
          const active = entry === filter;
          return (
            <Pressable
              // A stable key: the control a keyboard user just pressed keeps focus.
              key={entry}
              onPress={() => setFilter(entry)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              className="rounded-full active:opacity-80"
            >
              {/* Its look is keyed by state instead: on web a changed class can
                  keep the old one beside it. */}
              <View
                key={active ? 'on' : 'off'}
                className={
                  active
                    ? 'h-9 justify-center rounded-full bg-white px-4'
                    : 'h-9 justify-center rounded-full bg-white/10 px-4'
                }
              >
                <Text
                  className={
                    active
                      ? 'text-[14px] font-medium text-black'
                      : 'text-[14px] font-medium text-white'
                  }
                  style={styles.medium}
                >
                  {filterLabel[entry]}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {history.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#FFFFFF" />
        </View>
      ) : history.isError && sections.length === 0 ? (
        <View className="flex-1 items-center justify-center gap-4 px-8">
          <Text className="text-center text-base text-white/70">
            Your rewards history could not be loaded.
          </Text>
          <Button
            variant="secondary"
            className="rounded-[30px] px-8"
            onPress={() => history.refetch()}
          >
            <Text>Try again</Text>
          </Button>
        </View>
      ) : sections.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text
            className="text-center text-[15px] leading-[22px] text-white/60"
            style={styles.regular}
          >
            {copy.historyEmpty}
          </Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={item => item.id}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (history.hasNextPage && !history.isFetchingNextPage) void history.fetchNextPage();
          }}
          renderSectionHeader={({ section }) => (
            <Text
              className="px-1 pb-3 pt-5 text-[16px] leading-6 text-white/60"
              style={styles.regular}
            >
              {section.title}
            </Text>
          )}
          renderItem={({ item, index, section }) => (
            <HistoryRow
              item={item}
              copy={copy}
              first={index === 0}
              last={index === section.data.length - 1}
            />
          )}
          ListFooterComponent={
            history.isFetchingNextPage ? (
              <View className="py-6">
                <ActivityIndicator color="#FFFFFF" />
              </View>
            ) : history.isFetchNextPageError ? (
              // The rows already loaded stay; older ones failed, and say so.
              <View className="items-center gap-3 py-6">
                <Text className="text-center text-[14px] text-white/60" style={styles.regular}>
                  Older rewards could not be loaded.
                </Text>
                <Button
                  variant="secondary"
                  className="rounded-[30px] px-6"
                  onPress={() => void history.fetchNextPage()}
                >
                  <Text>Try again</Text>
                </Button>
              </View>
            ) : null
          }
        />
      )}
    </View>
  );
}

/** The row's tag: Eli's history says only Pending; Your rewards says why. */
function statusTag(item: CashbackAssetHistoryItem, copy: CashbackAssetCopy) {
  switch (item.status) {
    case 'held':
      return {
        text: copy.statusHeld ?? copy.pendingStatus,
        color: AMBER,
        background: 'bg-[#FFD151]/15',
      };
    case 'pending':
      return { text: copy.pendingStatus, color: AMBER, background: 'bg-[#FFD151]/15' };
    case 'ready':
      return { text: copy.statusReady, color: BRAND, background: 'bg-brand/15' };
    case 'processing':
      return {
        text: copy.statusProcessing,
        color: 'rgba(255,255,255,0.7)',
        background: 'bg-white/10',
      };
    default:
      return {
        text: copy.statusClaimed,
        color: 'rgba(255,255,255,0.7)',
        background: 'bg-white/10',
      };
  }
}

function sourceLabel(item: CashbackAssetHistoryItem, copy: CashbackAssetCopy): string {
  switch (item.source) {
    case 'referral':
      return copy.sourceReferral;
    case 'ai_api_cashback':
      return copy.sourceAiApi ?? copy.sourceCard;
    default:
      return copy.sourceCard;
  }
}

function HistoryRow({
  item,
  copy,
  first,
  last,
}: {
  item: CashbackAssetHistoryItem;
  copy: CashbackAssetCopy;
  first: boolean;
  last: boolean;
}) {
  const Icon = SOURCE_ICON[item.source] ?? CreditCard;
  const tag = statusTag(item, copy);
  const link = cashbackTxUrl(item.chainId, item.txHash);
  const open = link
    ? () =>
        Linking.openURL(link).catch(() =>
          Toast.show({ type: 'error', text1: 'Couldn’t open the transaction' }),
        )
    : undefined;

  return (
    <Pressable
      onPress={open}
      disabled={!open}
      accessibilityRole={open ? 'link' : undefined}
      className={cn(
        'flex-row items-center gap-3 bg-card px-4 py-4',
        first && 'rounded-t-[20px]',
        last && 'rounded-b-[20px]',
        !first && 'border-t border-white/5',
        open && 'active:opacity-80',
      )}
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
        <Icon size={18} color="#FFFFFF" />
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <Text
          className="text-[16px] font-semibold leading-6 text-white"
          style={styles.semibold}
          numberOfLines={1}
        >
          {sourceLabel(item, copy)}
        </Text>
        <View className="flex-row items-center gap-2">
          <Text className="text-[13px] leading-4 text-white/50" style={styles.regular}>
            {formatHistoryDate(item.earnedAt)}
          </Text>
          <View className={cn('rounded-md px-2 py-0.5', tag.background)}>
            <Text
              className="text-[12px] font-medium leading-4"
              style={[styles.medium, { color: tag.color }]}
            >
              {tag.text}
            </Text>
          </View>
        </View>
      </View>
      <View className="items-end gap-1">
        <Text className="text-[16px] font-semibold leading-6 text-white" style={styles.semibold}>
          {formatRewardUsd(item.usd)}
        </Text>
        <Text className="text-[13px] leading-4 text-white/50" style={styles.regular}>
          {item.tokenAmount
            ? formatTokenAmount(item.tokenAmount, item.payoutToken)
            : // A held reward is in no asset until one is picked.
              item.status === 'held'
              ? ''
              : item.label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingBottom: 32 },
  regular: { fontFamily: 'MonaSans_400Regular' },
  medium: { fontFamily: 'MonaSans_500Medium', fontWeight: 'normal' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});
