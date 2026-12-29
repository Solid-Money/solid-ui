import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import * as Sentry from '@sentry/react-native';
import { Bot } from 'lucide-react-native';

import Trash from '@/assets/images/trash';
import ActivityStatusPill from '@/components/Activity/ActivityStatusPill';
import ActivityTokenIcon, { getActivityBadge } from '@/components/Activity/ActivityTokenIcon';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { getTransactionCategory, TRANSACTION_DETAILS } from '@/constants/transaction';
import { useContactNames } from '@/hooks/useContactNames';
import { useDimension } from '@/hooks/useDimension';
import { useDirectDepositSession } from '@/hooks/useDirectDepositSession';
import { activityAmountSymbol, isPaidWithAiApiCredits } from '@/lib/aiApiCharge';
import { getAsset } from '@/lib/assets';
import { formatBtcRowAmount } from '@/lib/btcAmount';
import getTokenIcon from '@/lib/getTokenIcon';
import { BTC_DISPLAY_DECIMALS } from '@/lib/soBtc';
import {
  TokenIcon,
  TransactionCategory,
  TransactionDirection,
  TransactionStatus,
  TransactionType,
} from '@/lib/types';
import { cn, compactNumberFormat, formatNumber } from '@/lib/utils';
import { formatActivitySymbol, formatActivityTimestamp } from '@/lib/utils/activity';
import { isPayoutAwaitingFunds } from '@/lib/utils/payoutAwaitingFunds';
import { getTransferCategory, getTransferTitle } from '@/lib/utils/transferPresentation';

const isNative = Platform.OS !== 'web';

const formatRowAmount = (amount: string, symbol?: string) => {
  const value = Number(amount);
  if (isNative && Number.isFinite(value) && Math.abs(value) >= 10_000) {
    return compactNumberFormat(value);
  }

  // BTC amounts need up to six places so fractions of a coin stay visible.
  return /btc/i.test(symbol ?? '')
    ? formatBtcRowAmount(amount, BTC_DISPLAY_DECIMALS)
    : formatNumber(value, 2);
};

type TransactionClassNames = {
  container?: string;
};

interface TransactionProps {
  title: string;
  amount: string;
  status: TransactionStatus;
  hash?: string;
  type: TransactionType;
  classNames?: TransactionClassNames;
  symbol?: string;
  logoUrl?: string;
  onPress?: () => void;
  clientTxId?: string;
  metadata?: Record<string, any>;
  /** The other side of a send or receive, which names the row ("Sent to Alice"). */
  fromAddress?: string;
  toAddress?: string;
  timestamp?: string;
  showTimestamp?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
}

const Transaction = ({
  title,
  amount,
  status,
  hash,
  classNames,
  symbol,
  logoUrl,
  onPress,
  type,
  clientTxId,
  metadata,
  fromAddress,
  toAddress,
  timestamp,
  showTimestamp = true,
  isFirst = false,
  isLast = false,
}: TransactionProps) => {
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const { deleteDirectDepositSession } = useDirectDepositSession();
  const { isScreenMedium } = useDimension();
  // Only a send or receive is named by its counterparty, so only those rows need the contacts.
  const contacts = useContactNames({
    enabled: type === TransactionType.SEND || type === TransactionType.RECEIVE,
  });
  const displayTitle = getTransferTitle(
    { type, title, status, amount, symbol: symbol ?? '', fromAddress, toAddress, metadata },
    contacts,
  );

  const isPending = status === TransactionStatus.PENDING;
  const isDetected = status === TransactionStatus.DETECTED;
  const isFailed = status === TransactionStatus.FAILED;
  const isCancelled = status === TransactionStatus.CANCELLED;
  const isProcessing = status === TransactionStatus.PROCESSING;
  const isExpired = status === TransactionStatus.EXPIRED;
  const isRefunded = status === TransactionStatus.REFUNDED;
  const isTransferredToSafe = status === TransactionStatus.TRANSFERRED_TO_SAFE;
  const transactionDetails = TRANSACTION_DETAILS[type];

  // Only show badge for failed status

  const statusBadge = isFailed
    ? {
        text: 'Failed',
        bgColor: 'bg-red-500/20',
        textColor: 'text-red-400',
      }
    : isExpired
      ? {
          text: 'Expired',
          bgColor: 'bg-orange-500/20',
          textColor: 'text-orange-400',
        }
      : isRefunded
        ? {
            text: 'Refunded',
            bgColor: 'bg-purple-500/20',
            textColor: 'text-purple-400',
          }
        : isTransferredToSafe
          ? {
              text: 'Sent to Safe',
              bgColor: 'bg-blue-500/20',
              textColor: 'text-blue-400',
            }
          : null;

  // Check if this is a direct deposit with no amount yet
  const isDirectDeposit = clientTxId?.startsWith('direct_deposit_');
  const isCardDeposit = metadata?.destinationType === 'RAIN_CARD';
  const hasNoAmount = !amount || amount === '0' || parseFloat(amount) === 0;

  // Determine status message for direct deposits with no amount
  const getDirectDepositStatusMessage = () => {
    if (!isDirectDeposit || !hasNoAmount) return null;
    if (isFailed) return 'Failed';
    if (isExpired) return 'Expired';
    if (isRefunded) return 'Refunded';
    if (isTransferredToSafe) return 'Sent to Safe';
    if (isDetected) return 'Transfer detected';
    if (isProcessing || (isPending && isCardDeposit)) return 'Processing deposit...';
    return null;
  };

  const directDepositStatusMessage = getDirectDepositStatusMessage();

  // Determine if we should show progress indicator (for pending/processing direct deposits)
  const isPendingOrProcessing = isPending || isDetected || isProcessing;
  const directDepositIsPendingOrProcessing = isDirectDeposit && isPendingOrProcessing;

  const handleDeleteConfirm = async () => {
    if (!isDirectDeposit || !clientTxId) return;

    try {
      setIsDeleting(true);
      await deleteDirectDepositSession(clientTxId);
      setIsDeleteDialogOpen(false);
    } catch (error) {
      console.error('Failed to delete direct deposit session:', error);
      Sentry.captureException(error, {
        tags: {
          type: 'delete_direct_deposit_error',
          clientTxId,
        },
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeletePress = (e: any) => {
    e.stopPropagation();
    setIsDeleteDialogOpen(true);
  };

  if (!transactionDetails) {
    console.error('[Transaction] Unknown transaction type:', type, {
      title,
      amount,
      status,
      symbol,
    });

    Sentry.captureException(new Error(`Unknown transaction type: ${type}`), {
      tags: {
        type: 'unknown_transaction_type',
        transaction_type: type,
      },
      extra: {
        title,
        amount,
        status,
        symbol,
      },
    });
  }

  const isIncoming = transactionDetails?.sign === TransactionDirection.IN;
  const isReward = transactionDetails?.category === TransactionCategory.REWARD;
  const isDeposit = type === TransactionType.DEPOSIT;
  const isSavingsDeposit =
    isDeposit && (symbol?.toLowerCase() === 'sousd' || symbol?.toLowerCase() === 'sofuse');
  const isSuccess = status === TransactionStatus.SUCCESS;
  const hideSavingsAmount = isSavingsDeposit && (isPending || isProcessing || (isSuccess && !hash));

  const statusTextColor = isFailed
    ? 'text-red-400'
    : isExpired
      ? 'text-orange-400'
      : isRefunded
        ? 'text-purple-400'
        : isTransferredToSafe
          ? 'text-blue-400'
          : isCancelled
            ? ''
            : isIncoming || isSavingsDeposit
              ? 'text-brand'
              : '';

  const statusColorStyle = isFailed
    ? { color: '#f87171' }
    : isExpired
      ? { color: '#fb923c' }
      : isRefunded
        ? { color: '#c084fc' }
        : isTransferredToSafe
          ? { color: '#60a5fa' }
          : isCancelled
            ? undefined
            : isIncoming || isSavingsDeposit
              ? { color: 'hsl(109, 82%, 72%)' }
              : undefined;

  const statusSign = isFailed
    ? TransactionDirection.FAILED
    : isExpired || isRefunded || isTransferredToSafe
      ? TransactionDirection.CANCELLED
      : isCancelled
        ? TransactionDirection.CANCELLED
        : isDeposit
          ? isSavingsDeposit
            ? TransactionDirection.IN
            : ''
          : (transactionDetails?.sign ?? '');

  // Credits are dollars bought by card: no token to draw or name.
  const paidWithCredits = isPaidWithAiApiCredits({ type, metadata });
  const amountSymbol = activityAmountSymbol({ type, symbol, metadata });
  const tokenIcon: TokenIcon = paidWithCredits
    ? {
        type: 'component',
        component: (
          <View className="h-11 w-11 items-center justify-center rounded-full bg-[#2A2A2A]">
            <Bot size={22} color="white" strokeWidth={1.75} />
          </View>
        ),
      }
    : getTokenIcon({
        logoUrl,
        tokenSymbol: symbol?.toLowerCase() === 'usdc.e' ? 'USDC' : symbol,
        size: 44,
      });
  const activityBadge = getActivityBadge(type);

  // Pending and processing get a chip of their own (Figma 24781:7724) rather
  // than a line of description, so the description stays free to say what the
  // transaction actually was — "Send" beats "Pending" for a row the user is
  // scanning to recognise.
  //
  // A direct deposit that has no amount yet is the exception: its whole right
  // column is already the status message, and a chip saying the same thing twice
  // on one row is noise.
  //
  // A payout waiting on our payout wallet reads "Pending": it is held on our
  // side and goes out by itself once the wallet is topped up, with nothing for
  // the user to do — "Processing" would suggest it is already moving.
  const pendingPill = directDepositStatusMessage
    ? null
    : isPending || (isProcessing && isPayoutAwaitingFunds(metadata))
      ? isCardDeposit && isDirectDeposit
        ? 'Processing'
        : 'Pending'
      : isDetected || isProcessing
        ? 'Processing'
        : null;

  const getDescription = () => {
    if (isFailed) return 'Failed';
    if (isExpired) return 'Expired';
    if (isRefunded) return 'Refunded';
    if (isTransferredToSafe) return 'Sent to Safe';
    if (isCancelled) return 'Cancelled';
    if (isSuccess && isDeposit) return 'Complete';
    // "Card refund" for a refund the backend recognised, rather than a bare "Receive".
    return getTransferCategory({ metadata }) ?? getTransactionCategory(type, title) ?? 'Unknown';
  };

  const formattedTimestamp = timestamp ? formatActivityTimestamp(timestamp) : null;
  const showsStatusText = Boolean(
    directDepositStatusMessage || amount === '0' || hideSavingsAmount,
  );

  return (
    <Pressable
      onPress={onPress}
      className={cn(
        'flex-row items-center gap-2 bg-[#1C1C1E] px-4 py-4',
        !isLast && 'border-b border-[#2C2C2E]',
        isFirst && 'rounded-t-[20px]',
        isLast && 'rounded-b-[20px]',
        classNames?.container,
      )}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-2 md:gap-4">
        <ActivityTokenIcon tokenIcon={tokenIcon} size={44} badge={activityBadge} variant="list" />
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="text-base font-medium web:text-lg" numberOfLines={1}>
            {displayTitle}
          </Text>
          <View className="flex-row items-center gap-1">
            {isReward && (
              <Image
                source={getAsset('images/green-diamond.png')}
                style={{ width: 12, height: 12 }}
                contentFit="contain"
                alt="Reward indicator"
              />
            )}
            <Text className="text-sm font-medium text-muted-foreground">{getDescription()}</Text>
          </View>
          {pendingPill && <ActivityStatusPill label={pendingPill} />}
        </View>
        {(isFailed || isExpired || isRefunded || isTransferredToSafe) && statusBadge && (
          <View className={cn(statusBadge.bgColor, 'shrink-0 rounded-full px-2 py-1')}>
            <Text className={cn(statusBadge.textColor, 'text-xs font-bold')}>
              {statusBadge.text}
            </Text>
          </View>
        )}
      </View>

      {formattedTimestamp && isScreenMedium && showTimestamp && (
        <Text className="max-w-[40%] shrink-0 text-center text-sm font-medium text-muted-foreground">
          {formattedTimestamp}
        </Text>
      )}

      <View
        className={cn(
          'shrink-0 items-end',
          isNative && 'max-w-[50%]',
          showsStatusText && 'max-w-[40%]',
        )}
      >
        {showsStatusText ? (
          <Text
            className={cn(
              'text-sm font-medium',
              isFailed
                ? 'text-red-400'
                : isExpired
                  ? 'text-orange-400'
                  : isRefunded
                    ? 'text-purple-400'
                    : isTransferredToSafe
                      ? 'text-blue-400'
                      : 'text-muted-foreground',
            )}
          >
            {directDepositStatusMessage ??
              (hideSavingsAmount && isSuccess ? 'Confirming amount...' : null)}
          </Text>
        ) : (
          <Text
            className={cn('text-right text-base font-medium web:text-lg', statusTextColor)}
            style={statusColorStyle}
            numberOfLines={1}
          >
            {statusSign}
            {formatRowAmount(amount, amountSymbol)} {formatActivitySymbol(amountSymbol)}
          </Text>
        )}
        {directDepositIsPendingOrProcessing && !isCardDeposit && (
          <Pressable
            onPress={handleDeletePress}
            className="h-10 w-10 items-center justify-center rounded-full bg-popover p-0 web:transition-colors web:hover:bg-muted"
          >
            <Trash />
          </Pressable>
        )}
      </View>

      <ResponsiveDialog
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        title="Delete direct deposit?"
        contentClassName="max-w-sm px-6 py-6"
        mobilePlacement="center"
      >
        <View className="flex flex-col gap-6">
          <Text className="text-base text-muted-foreground">
            Are you sure you want to delete this direct deposit session? This action cannot be
            undone.
          </Text>
          <View className="flex flex-row gap-3">
            <Button
              onPress={() => setIsDeleteDialogOpen(false)}
              className="h-12 flex-1 rounded-2xl bg-white/10 web:hover:bg-white/15"
              disabled={isDeleting}
            >
              <Text className="text-base font-semibold text-white">Cancel</Text>
            </Button>
            <Button
              onPress={handleDeleteConfirm}
              className="h-12 flex-1 rounded-2xl bg-red-500 web:hover:bg-red-600"
              disabled={isDeleting}
            >
              {isDeleting ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Text className="text-base font-semibold text-white">Delete</Text>
              )}
            </Button>
          </View>
        </View>
      </ResponsiveDialog>
    </Pressable>
  );
};

// Custom comparator: returns true if props are EQUAL (should NOT re-render).
// onPress is intentionally excluded: inline closures in renderItem create new references
// per-item, but the closure captures transaction data that IS compared via other props.
function areTransactionPropsEqual(
  prevProps: TransactionProps,
  nextProps: TransactionProps,
): boolean {
  return (
    prevProps.clientTxId === nextProps.clientTxId &&
    prevProps.status === nextProps.status &&
    prevProps.hash === nextProps.hash &&
    prevProps.timestamp === nextProps.timestamp &&
    prevProps.amount === nextProps.amount &&
    prevProps.title === nextProps.title &&
    prevProps.type === nextProps.type &&
    prevProps.symbol === nextProps.symbol &&
    prevProps.logoUrl === nextProps.logoUrl &&
    prevProps.showTimestamp === nextProps.showTimestamp &&
    prevProps.isFirst === nextProps.isFirst &&
    prevProps.isLast === nextProps.isLast &&
    prevProps.classNames?.container === nextProps.classNames?.container &&
    isPaidWithAiApiCredits(prevProps) === isPaidWithAiApiCredits(nextProps) &&
    prevProps.metadata?.destinationType === nextProps.metadata?.destinationType &&
    // The title and category are derived from these, not only from `title`.
    prevProps.fromAddress === nextProps.fromAddress &&
    prevProps.toAddress === nextProps.toAddress &&
    prevProps.metadata?.transferContext?.kind === nextProps.metadata?.transferContext?.kind
  );
}

export default React.memo(Transaction, areTransactionPropsEqual);
