import React from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, View } from 'react-native';
import { useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, History, RotateCw } from 'lucide-react-native';

import Loading from '@/components/Loading';
import PageLayout from '@/components/PageLayout';
import RenderTokenIcon from '@/components/RenderTokenIcon';
import TransactionDrawer from '@/components/Transaction/TransactionDrawer';
import TransactionDropdown from '@/components/Transaction/TransactionDropdown';
import { BackButton } from '@/components/ui/back-button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { useCardProvider } from '@/hooks/useCardProvider';
import { cardTransactionsQueryKey, useCardTransactions } from '@/hooks/useCardTransactions';
import { usePreviousCardTransactions } from '@/hooks/usePreviousCardTransactions';
import getTokenIcon from '@/lib/getTokenIcon';
import { CardProvider, CardTransaction, CardTransactionCategory } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  formatCardAmountWithCurrency,
  getColorForTransaction,
  getInitials,
} from '@/lib/utils/cardHelpers';

export default function CardTransactions() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    isError,
    refetch,
    isFetching,
  } = useCardTransactions();
  const { provider } = useCardProvider();
  // Someone moved from a Rain card to Wirex: the feed above starts at the
  // switch, so offer the replaced card's history alongside it.
  const previousCard = usePreviousCardTransactions({
    enabled: provider === CardProvider.WIREX,
  });
  const replacedCard = previousCard.data?.pages[0]?.card ?? null;
  const replacedCount = previousCard.data?.pages[0]?.total_count ?? 0;

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  };

  const getTransactionClassName = (totalTransactions: number, index: number) => {
    // Remove bottom border for last item only
    if (index === totalTransactions - 1) return 'border-b-0';
    return '';
  };

  const renderTransaction = ({ item, index }: { item: CardTransaction; index: number }) => {
    const isPurchase = item.category === CardTransactionCategory.PURCHASE;
    const merchantName = item.merchant_name || item.description;
    const merchantLocation = [item.merchant_city, item.merchant_country]
      .filter(Boolean)
      .join(' ') || undefined;
    const color = getColorForTransaction(merchantName);

    const transactionUrl = item.crypto_transaction_details?.tx_hash
      ? `https://etherscan.io/tx/${item.crypto_transaction_details.tx_hash}`
      : undefined;

    return (
      <Pressable
        className={cn(
          'flex-row items-center justify-between p-4 md:px-6',
          'border-b border-border/40',
          getTransactionClassName(allTransactions.length, index),
        )}
      >
        <View className="mr-2 flex-1 flex-row items-center gap-2 md:gap-4">
          {isPurchase ? (
            <View
              className="items-center justify-center overflow-hidden rounded-full"
              style={{ width: 34, height: 34, backgroundColor: color.bg }}
            >
              <Text className="text-base font-semibold" style={{ color: color.text }}>
                {getInitials(merchantName)}
              </Text>
            </View>
          ) : (
            <RenderTokenIcon
              tokenIcon={getTokenIcon({
                tokenSymbol: item.currency?.toUpperCase(),
                size: 34,
              })}
              size={34}
            />
          )}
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
              {formatDate(item.posted_at)}
              {', '}
              {formatTime(item.posted_at)}
            </Text>
          </View>
        </View>
        <View className="shrink-0 flex-row items-center gap-2 md:gap-10">
          <Text className={`text-right font-bold text-white`}>
            {formatCardAmountWithCurrency(item.amount, item.currency, provider)}
          </Text>
          {Platform.OS === 'web' ? (
            <TransactionDropdown url={transactionUrl} />
          ) : (
            <TransactionDrawer url={transactionUrl} />
          )}
        </View>
      </Pressable>
    );
  };

  const allTransactions = data?.pages.flatMap(page => page.data) ?? [];

  if (isError && !isLoading) {
    return (
      <PageLayout desktopOnly scrollable={false}>
        <View className="flex-1 items-center justify-center">
          <Text className="mb-4 text-gray-400">Failed to load transactions</Text>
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
          <View className="mb-8 flex-row items-center justify-between">
            <BackButton fallbackHref={path.CARD_DETAILS} />
            <Text className="text-center text-xl font-semibold text-white md:text-2xl">
              Solid card transactions
            </Text>
            <Pressable
              onPress={() => {
                queryClient.invalidateQueries({ queryKey: cardTransactionsQueryKey });
              }}
              className="web:hover:opacity-70"
            >
              {isFetching ? (
                <ActivityIndicator color="white" size="small" />
              ) : (
                <RotateCw color="white" />
              )}
            </Pressable>
          </View>
          {replacedCard && replacedCount > 0 && (
            <Pressable
              onPress={() => router.push(path.CARD_PREVIOUS_TRANSACTIONS)}
              className="mb-4 flex-row items-center justify-between rounded-xl bg-card px-4 py-3 web:hover:opacity-80"
            >
              <View className="flex-1 flex-row items-center gap-3">
                <History size={18} color="#A1A1AA" />
                <View className="flex-1">
                  <Text className="font-medium text-white">Previous card</Text>
                  <Text className="text-sm text-muted-foreground" numberOfLines={1}>
                    {replacedCount} {replacedCard.currency} transaction
                    {replacedCount === 1 ? '' : 's'} from before your new card
                  </Text>
                </View>
              </View>
              <ChevronRight size={18} color="#A1A1AA" />
            </Pressable>
          )}
        </View>

        {allTransactions.length ? (
          <View className="flex-1 px-4">
            <View className="flex-1 overflow-hidden rounded-xl bg-card md:rounded-twice">
              <FlashList
                data={allTransactions}
                renderItem={renderTransaction}
                keyExtractor={item => item.id}
                onEndReached={() => {
                  if (hasNextPage && !isFetchingNextPage) {
                    fetchNextPage();
                  }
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
            <Text className="text-muted-foreground">No transactions yet</Text>
          </View>
        )}
      </View>
    </PageLayout>
  );
}
