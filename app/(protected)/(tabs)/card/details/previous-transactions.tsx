import React from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { RotateCw } from 'lucide-react-native';

import Loading from '@/components/Loading';
import PageLayout from '@/components/PageLayout';
import { BackButton } from '@/components/ui/back-button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { usePreviousCardTransactions } from '@/hooks/usePreviousCardTransactions';
import { CardProvider, CardTransaction } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  formatCardAmountWithCurrency,
  getColorForTransaction,
  getInitials,
} from '@/lib/utils/cardHelpers';

const formatDay = (dateString?: string) =>
  dateString
    ? new Date(dateString).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';

const formatTime = (dateString?: string) =>
  dateString
    ? new Date(dateString).toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : '';

/**
 * Transactions on the card the user replaced. When a Rain cardholder moved to
 * Wirex the card screen started following the new card, and their earlier
 * (USD) history vanished from the app — though every transaction is still on
 * record. This lists it, read-only, as it was recorded.
 */
export default function PreviousCardTransactions() {
  const {
    data,
    isLoading,
    isError,
    refetch,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = usePreviousCardTransactions();

  const card = data?.pages[0]?.card ?? null;
  const transactions = data?.pages.flatMap(page => page.data) ?? [];

  const renderTransaction = ({ item, index }: { item: CardTransaction; index: number }) => {
    const merchantName = item.merchant_name || item.description;
    const merchantLocation =
      [item.merchant_city, item.merchant_country].filter(Boolean).join(' ') || undefined;
    const color = getColorForTransaction(merchantName);
    const when = item.posted_at || item.authorized_at;
    const declined = item.status === 'declined';

    return (
      <View
        className={cn(
          'flex-row items-center justify-between p-4 md:px-6',
          index === transactions.length - 1 ? 'border-b-0' : 'border-b border-border/40',
        )}
      >
        <View className="mr-2 flex-1 flex-row items-center gap-2 md:gap-4">
          <View
            className="items-center justify-center overflow-hidden rounded-full"
            style={{ width: 34, height: 34, backgroundColor: color.bg }}
          >
            <Text className="text-base font-semibold" style={{ color: color.text }}>
              {getInitials(merchantName)}
            </Text>
          </View>
          <View className="flex-1">
            <Text className="text-lg font-medium" numberOfLines={1}>
              {merchantName}
            </Text>
            {merchantLocation && (
              <Text className="text-sm text-muted-foreground" numberOfLines={1}>
                {merchantLocation}
              </Text>
            )}
            <Text className="text-sm text-muted-foreground" numberOfLines={1}>
              {formatDay(when)}
              {when ? `, ${formatTime(when)}` : ''}
              {declined ? ' · Declined' : ''}
            </Text>
          </View>
        </View>
        <Text
          className={cn(
            'shrink-0 text-right font-bold',
            declined ? 'text-muted-foreground' : 'text-white',
          )}
        >
          {formatCardAmountWithCurrency(
            item.amount,
            item.currency || card?.currency || 'USD',
            CardProvider.RAIN,
          )}
        </Text>
      </View>
    );
  };

  if (isError && !isLoading) {
    return (
      <PageLayout desktopOnly scrollable={false}>
        <View className="flex-1 items-center justify-center">
          <Text className="mb-4 text-gray-400">Failed to load your previous card</Text>
          <Pressable
            onPress={() => refetch()}
            className="flex-row items-center rounded-lg bg-[#2E2E2E] px-4 py-2"
          >
            <RotateCw size={16} color="white" className="mr-2" />
            <Text className="text-white">Try Again</Text>
          </Pressable>
        </View>
      </PageLayout>
    );
  }

  return (
    <PageLayout desktopOnly scrollable={false} isLoading={isLoading}>
      <View className="mx-auto w-full max-w-[600px] flex-1">
        <View className="px-8 pt-8">
          <View className="mb-4 flex-row items-center justify-between">
            <BackButton fallbackHref={path.CARD_TRANSACTIONS} />
            <Text className="text-center text-xl font-semibold text-white md:text-2xl">
              Previous card
            </Text>
            <View style={{ width: 24 }} />
          </View>
          {card && (
            <Text className="mb-4 text-center text-sm text-muted-foreground">
              Your {card.currency} card, replaced on {formatDay(card.retiredAt)}. These are kept for
              your records.
            </Text>
          )}
        </View>

        {transactions.length ? (
          <View className="flex-1 px-4">
            <View className="flex-1 overflow-hidden rounded-xl bg-card md:rounded-twice">
              <FlashList
                data={transactions}
                renderItem={renderTransaction}
                keyExtractor={item => item.id}
                onEndReached={() => {
                  if (hasNextPage && !isFetchingNextPage) fetchNextPage();
                }}
                onEndReachedThreshold={0.5}
                refreshControl={
                  <RefreshControl
                    refreshing={isFetching && !isFetchingNextPage && !isLoading}
                    onRefresh={() => refetch()}
                    tintColor="#666"
                    colors={['#666']}
                  />
                }
                ListFooterComponent={
                  isFetchingNextPage ? (
                    <View className="py-4">
                      <Loading />
                    </View>
                  ) : null
                }
              />
            </View>
          </View>
        ) : (
          <View className="items-center px-4 py-8">
            <Text className="text-muted-foreground">
              {card ? 'No transactions on your previous card' : 'You have no previous card'}
            </Text>
          </View>
        )}
      </View>
    </PageLayout>
  );
}
