import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Sentry from '@sentry/react-native';
import { useQuery } from '@tanstack/react-query';
import { format, isValid, minutesToSeconds } from 'date-fns';
import {
  ArrowUpRight,
  ChevronRight,
  CreditCard,
  MessagesSquare,
  Wallet,
  X,
} from 'lucide-react-native';
import { isAddress as isEvmAddress, isAddressEqual, zeroAddress } from 'viem';
import { base, mainnet } from 'viem/chains';

import SupportIcon from '@/assets/images/support-svg';
import ActivityStatusPill, {
  type ActivityStatusTone,
} from '@/components/Activity/ActivityStatusPill';
import ActivityTokenIcon, { getActivityBadge } from '@/components/Activity/ActivityTokenIcon';
import CardActivityIcon from '@/components/Activity/CardActivityIcon';
import CardCreditDetailsCard from '@/components/Activity/CardCreditDetailsCard';
import CashbackDetailsCard from '@/components/Activity/CashbackDetailsCard';
import NotEnoughToPayCard from '@/components/Activity/NotEnoughToPayCard';
import SaveContactButton from '@/components/Activity/SaveContactButton';
import AiApiChargeDetail from '@/components/AiApi/AiApiChargeDetail';
import { CashbackDiamondIcon } from '@/components/Card/NewCardDetails/icons';
import CopyToClipboard from '@/components/CopyToClipboard';
import DepositStepper from '@/components/DepositStepper';
import EstimatedTime from '@/components/EstimatedTime';
import CategoryIcon from '@/components/Insights/CategoryIcon';
import PageLayout from '@/components/PageLayout';
import RenderTokenIcon from '@/components/RenderTokenIcon';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Underline } from '@/components/ui/underline';
import { path } from '@/constants/path';
import { getStockVaultByShareSymbol, getStockVaultByStockSymbol } from '@/constants/stockVaults';
import { getTransactionCategory, TRANSACTION_DETAILS } from '@/constants/transaction';
import { useActivity } from '@/hooks/useActivity';
import { useAddressPoisoningConfig } from '@/hooks/useAddressPoisoningConfig';
import useCancelOnchainWithdraw, {
  getCancelWithdrawTarget,
} from '@/hooks/useCancelOnchainWithdraw';
import { useCardDetails } from '@/hooks/useCardDetails';
import { useCardProvider } from '@/hooks/useCardProvider';
import { cardTransactionQueryKey, useCardTransactionFromList } from '@/hooks/useCardTransactions';
import { useCashbacks } from '@/hooks/useCashbacks';
import { useContactNames } from '@/hooks/useContactNames';
import { useKnownRecipients } from '@/hooks/useRecipientSafety';
import { useTransactionReceiptPolling } from '@/hooks/useTransactionReceiptPolling';
import { findImitatedAddress, formatAddress, isIndexerActivity } from '@/lib/addressPoisoning';
import { fetchActivityEvent, getCardTransaction } from '@/lib/api';
import { getAsset } from '@/lib/assets';
import { cashbackBaseUsd, usedCardCredit } from '@/lib/cardCredit';
import getTokenIcon from '@/lib/getTokenIcon';
import { isBridgePaymasterAddress } from '@/lib/protocolAddresses';
import { isSoFuseBaseConfigured } from '@/lib/soFuseBase';
import { formatDecimalAmount } from '@/lib/support/formatAmount';
import {
  CardFeeCategory,
  CardProvider,
  CardTransaction,
  CardTransactionCategory,
  CashbackType,
  TransactionDirection,
  TransactionStatus,
  TransactionType,
} from '@/lib/types';
import { cn, eclipseAddress, formatNumber, toTitleCase, withRefreshToken } from '@/lib/utils';
import { formatActivitySymbol } from '@/lib/utils/activity';
import { cardDeclineReason, isInsufficientDecline } from '@/lib/utils/cardDeclineReason';
import {
  cardRefundExplorerUrl,
  cardSweepExplorerUrl,
  cardTransactionExplorerUrl,
  formatCardAmount,
  formatCardFeeRate,
  formatCardRefundPaid,
  formatCardTransactionAmount,
  getCardMerchantMapsUrl,
  getCardMerchantPlace,
  getCardRefundLabel,
  getCashbackAmount,
  getPurchaseFee,
  getPurchaseRefundId,
  getRefundedPurchaseId,
  isOutgoingCardTransaction,
  mergeCardTransactionDetails,
} from '@/lib/utils/cardHelpers';
import { getCashbackPurchaseId } from '@/lib/utils/cashbackActivity';
import { CROSS_CHAIN_NETWORKS, NETWORK_ICONS } from '@/lib/utils/cross-chain-send';
import { findSavingsSibling } from '@/lib/utils/deduplicateTransactions';
import {
  getDepositProgressRows,
  isDepositWithSteps,
  isSavingsDestination,
} from '@/lib/utils/deposit-steps';
import { bankDepositFeeLine, readBankDepositFee } from '@/lib/utils/feePromotion';
import { getMerchantCategory } from '@/lib/utils/merchantCategory';
import { isPayoutAwaitingFunds } from '@/lib/utils/payoutAwaitingFunds';
import {
  getMonthKey,
  getSpendingCategory,
  getSpendTimestamp,
  getTransactionUsdAmount,
  SPENDING_CATEGORIES,
} from '@/lib/utils/spendingInsights';
import {
  getTransferCategory,
  getTransferSummary,
  getTransferTitle,
} from '@/lib/utils/transferPresentation';
import { formatWalletTopUpMoney, readWalletTopUpActivityFee } from '@/lib/walletTopUp';
import { openSupportDrawer, SupportDrawerRequest } from '@/store/useSupportDrawerStore';

type RowProps = {
  label: React.ReactNode;
  value: React.ReactNode;
  /**
   * A note about this row, on its own line beneath it and spanning the card's
   * width. For the rare row whose value needs a caveat that will not fit
   * right-aligned under the value itself.
   */
  caption?: React.ReactNode;
  className?: string;
  isLast?: boolean;
};

type LabelProps = {
  children: React.ReactNode;
};

type ValueProps = {
  children: React.ReactNode;
  className?: string;
};

type BackProps = {
  title: string;
  className?: string;
};

type SupportSectionProps = {
  /** A draft for Intercom plus a reference for the in-house chat. */
  transactionContext?: SupportDrawerRequest;
};

const DATE_FORMAT = "do MMM yyyy 'at' h:mm a";
const CARD_DATE_FORMAT = "MMM d yyyy 'at' h:mm a";

const Row = memo(function Row({ label, value, caption, isLast }: RowProps) {
  return (
    <View className={cn('border-b border-[#2C2C2E] px-6 py-5', isLast && 'border-b-0')}>
      <View className="flex-row items-center justify-between">
        {label}
        {value}
      </View>
      {caption}
    </View>
  );
});

// Figma 21287:5858 puts both sides of a detail row at 16px. Written as an exact
// pixel size rather than `text-base`/`text-lg`, because the Tailwind scale is
// remapped on native (`text-base` is 20px there, `text-lg` 22px) and the design
// asks for the same 16px on every platform.
const ROW_TEXT = 'text-[16px]';
/** The same size and weight as `Value`, for the rows that draw their own text. */
const ROW_VALUE_TEXT = cn(ROW_TEXT, 'font-bold');

const Label = memo(function Label({ children }: LabelProps) {
  return <Text className={cn(ROW_TEXT, 'font-medium text-[#ACACAC]')}>{children}</Text>;
});

const Value = memo(function Value({ children, className }: ValueProps) {
  return <Text className={cn(ROW_TEXT, 'font-bold', className)}>{children}</Text>;
});

const Back = memo(function Back({ title, className }: BackProps) {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; from?: string }>();

  const handleBackPress = useCallback(() => {
    if (params.from === 'card') {
      router.replace(path.CARD_INFO);
      return;
    }
    // Just pop this detail off. A detail is opened from wherever the tapped row
    // lives — the Activity list, but also a coin page's recent activity — and
    // `dismissTo(ACTIVITY)` sent every one of those back to the Activity list
    // instead. That mounted the whole unfiltered list (every transaction, both
    // card tabs) on top of the screen the user was actually on, which is what
    // made backing out of a coin page's transaction slow enough to hang.
    if (router.canGoBack()) {
      router.back();
      return;
    }
    // Deep link / notification: there is no screen underneath, so land on the
    // Activity list rather than leaving the user on a dead end.
    const tabParam = params.tab ? `?tab=${params.tab}` : '';
    router.dismissTo(`${path.ACTIVITY}${tabParam}` as any);
  }, [params.from, params.tab, router]);

  return (
    <View className="relative flex-row items-center justify-center">
      <View className="absolute left-0">
        <BackButton onPress={handleBackPress} />
      </View>
      {/* Inset past the back button, which is positioned on top of this row: the
          title is now a merchant name on a card transaction, and those run long
          enough to reach under it. Two lines rather than one so a long merchant
          name still reads in full. */}
      <Text
        numberOfLines={2}
        className={cn('mx-14 text-center text-lg font-semibold text-white', className)}
      >
        {title}
      </Text>
    </View>
  );
});

const SupportSection = memo(function SupportSection({ transactionContext }: SupportSectionProps) {
  const handleSupportPress = useCallback(() => {
    openSupportDrawer(transactionContext);
  }, [transactionContext]);

  return (
    <View className="mt-6 items-center">
      <Pressable
        onPress={handleSupportPress}
        className="flex-row items-center gap-2 active:opacity-70 web:hover:opacity-80"
      >
        <SupportIcon width={18} height={18} />
        <Text className="text-sm text-white/70">
          Got question?{' '}
          <Underline
            inline
            textClassName="text-sm text-white/70"
            borderColor="rgba(255, 255, 255, 0.7)"
          >
            Click here
          </Underline>{' '}
          to talk with support
        </Text>
      </Pressable>
    </View>
  );
});

type CardTransactionDetailProps = {
  transaction: CardTransaction;
  cardProvider?: CardProvider | null;
};

type DetailRow = {
  key: string;
  label: React.ReactNode;
  value: React.ReactNode;
  caption?: React.ReactNode;
};

type DetailCardProps = {
  rows: DetailRow[];
};

const DetailCard = memo(function DetailCard({ rows }: DetailCardProps) {
  if (!rows.length) return null;

  return (
    <View className="overflow-hidden rounded-twice bg-card">
      {rows.map((row, index) => (
        <Row
          key={row.key}
          label={row.label}
          value={row.value}
          caption={row.caption}
          isLast={index === rows.length - 1}
        />
      ))}
    </View>
  );
});

const ContactSupportCard = memo(function ContactSupportCard({
  transactionContext,
}: SupportSectionProps) {
  const handlePress = useCallback(() => {
    openSupportDrawer(transactionContext);
  }, [transactionContext]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      className="flex-row items-center justify-between rounded-twice bg-card p-5 active:opacity-70 web:transition-colors web:hover:bg-card-hover"
    >
      <View className="flex-row items-center gap-3">
        <MessagesSquare size={20} color="#FFFFFF" />
        <Text className="text-base font-medium text-white">Contact support</Text>
      </View>
      <ChevronRight size={18} color="#FFFFFF" />
    </Pressable>
  );
});

const CardTransactionDetail = memo(function CardTransactionDetail({
  transaction,
  cardProvider,
}: CardTransactionDetailProps) {
  const merchantName =
    transaction.merchant_name?.trim() || transaction.description?.trim() || 'Unknown';
  const merchantPlace = useMemo(() => getCardMerchantPlace(transaction), [transaction]);
  // Numeric MCC first; issuers that name the category instead (Wirex) send the
  // label ready to show, and there is no code for the lookup to resolve.
  const merchantCategory =
    getMerchantCategory(transaction.merchant_category_code) ?? transaction.merchant_category_label;
  const router = useRouter();
  // A purchase takes money, so it reads with a minus — the stored sign is the
  // ledger's and says the opposite. See `isOutgoingCardTransaction`.
  const isOutgoing = isOutgoingCardTransaction(transaction);
  const { data: cashbacks } = useCashbacks();
  const { data: cardDetails } = useCardDetails();
  const last4 = cardDetails?.card_details?.last_4;
  // Made on the card the user moved off (their old USD card). The current card's
  // last four digits would name the wrong card, so it is named for what it is.
  const isPreviousCard = !!transaction.previous_card;
  const cardLabel = isPreviousCard ? 'Previous card' : last4 ? `****${last4}` : 'Card';

  const txHash = transaction.crypto_transaction_details?.tx_hash;
  const explorerUrl = cardTransactionExplorerUrl(transaction.crypto_transaction_details);
  // Our own settlement of the purchase: the soUSD that left the user's Safe on
  // Fuse to reimburse the issuer. Only cards that spend against savings have one.
  // The dollar equivalent of a foreign charge. Suppressed when the card was
  // charged in dollars already, where it would just repeat the line above it.
  // Signed to follow the charge rather than itself: it is stored unsigned.
  const usdEquivalent = useMemo(() => {
    const code = transaction.currency?.trim().toUpperCase();
    if (!transaction.usd_amount || !code || code === 'USD') return undefined;
    return formatCardTransactionAmount(transaction.usd_amount, isOutgoing, cardProvider);
  }, [transaction.usd_amount, transaction.currency, cardProvider, isOutgoing]);

  const spend = transaction.spend_details;
  const purchaseFee = getPurchaseFee(transaction);
  const isCreditFee = purchaseFee?.category === CardFeeCategory.CREDIT_SPEND;
  const sweepHash = spend?.sweep_tx_hash;
  const sweepUrl = cardSweepExplorerUrl(spend);
  // Money coming back, and what was taken out of it on the way. See `CardRefundDetails`.
  const refund = spend?.refund;
  // A refund Wirex reported on the purchase itself is listed as two rows, the
  // purchase and the refund, and each links to the other. See `getRefundedPurchaseId`.
  const isRefund = transaction.category === CardTransactionCategory.REFUND;
  const refundedPurchaseId = getRefundedPurchaseId(transaction);
  const refundRowId = getPurchaseRefundId(transaction);
  const refundLabel = getCardRefundLabel(transaction);
  const { transaction: refundedPurchase } = useCardTransactionFromList(refundedPurchaseId);
  const refundedPurchaseDate = useMemo(() => {
    const dateStr = refundedPurchase?.authorized_at || refundedPurchase?.posted_at;
    const date = dateStr ? new Date(dateStr) : undefined;
    return date && isValid(date) ? date : undefined;
  }, [refundedPurchase?.authorized_at, refundedPurchase?.posted_at]);
  // Once the refund has a row of its own, its payout figures are shown there and
  // not repeated on the purchase. Support still gets them from either screen.
  const refundLeg = refundRowId ? undefined : refund;
  const refundUrl = cardRefundExplorerUrl(refundLeg);
  // Card credit this purchase used, when it used any (Wirex only).
  const cardCredit = usedCardCredit(transaction.card_credit) ? transaction.card_credit : undefined;
  const isApproved = transaction.status === 'approved';
  const isDeclined = transaction.status === 'declined';
  const isReversed = transaction.status === 'reversed';
  const postedDate = useMemo(() => {
    const dateStr = isApproved
      ? transaction.authorized_at || transaction.posted_at
      : transaction.posted_at || transaction.authorized_at;
    return dateStr ? new Date(dateStr) : new Date();
  }, [isApproved, transaction.authorized_at, transaction.posted_at]);

  // Why we refused the charge, in the most specific terms we have — our own
  // decline code where it says more than the issuer's reason, which collapses
  // several distinct causes onto "insufficient funds".
  const declineReason = useMemo(() => cardDeclineReason(transaction), [transaction]);
  // A Wirex payment the balance did not cover, which the cardholder can fix from
  // here. Our own code when the ledger answered; Wirex's reason otherwise, which is
  // the same "insufficient" for a limit decline — the card's live comparison then
  // says the balance already covers it rather than offering money they have.
  // Never on a previous card's row: that card was Rain's, and topping up the
  // current one would not have paid it.
  const isNotEnoughToPay = useMemo(
    () =>
      isDeclined &&
      !isPreviousCard &&
      cardProvider === CardProvider.WIREX &&
      isInsufficientDecline(transaction),
    [isDeclined, isPreviousCard, cardProvider, transaction],
  );

  // Support needs the ledger side to trace a purchase whose sweep is stuck or
  // failed; none of it is worth a row on screen, but all of it belongs in the
  // message the user sends.
  const spendContext = useMemo(() => {
    if (!spend) return '';
    const lines = [
      transaction.usd_amount && `USD value: ${transaction.usd_amount}`,
      spend.so_usd_amount && `soUSD: ${spend.so_usd_amount}`,
      spend.state && `Settlement: ${spend.state}`,
      // The raw code, not the sentence the row shows: support is triaging
      // against the ledger, where EXCEEDS_PER_TX_LIMIT and INSUFFICIENT_FUNDS
      // are different findings that our cardholder copy deliberately softens.
      spend.decline_reason && `Decline code: ${spend.decline_reason}`,
      sweepHash && `Sweep: ${sweepHash}`,
      // The refund leg, because "why is my refund short" is the question this
      // screen's refund rows exist to pre-empt — and the one people still write
      // in about. Support needs the gross and the deduction, not just the net.
      refund && `Refund: ${refund.status} ${refund.paid_usd} of ${refund.gross_usd} USD`,
      refund?.cashback_deducted_usd &&
        `Cashback withheld from refund: ${refund.cashback_deducted_usd} USD`,
      refund?.tx_hash && `Refund tx: ${refund.tx_hash}`,
      // Card credit changes what left the balance, so support needs the split.
      cardCredit &&
        `Card bonus: ${cardCredit.used_usd} USD used, ${cardCredit.from_balance_usd} USD from balance (${cardCredit.state})`,
    ].filter(Boolean);
    return lines.length ? `\n${lines.join('\n')}` : '';
  }, [spend, sweepHash, refund, transaction.usd_amount, cardCredit]);

  const transactionContext = useMemo<SupportDrawerRequest>(
    () => ({
      chatMessage: `Question about card transaction:\n\nMerchant: ${merchantName}\nAmount: ${formatCardTransactionAmount(transaction.amount, isOutgoing, cardProvider, transaction.currency)}\nDate: ${format(postedDate, DATE_FORMAT)}\nTransaction ID: card-${transaction.id}${spendContext}\n\nMy question: `,
      // Display only: the server looks the purchase up by id.
      context: {
        kind: 'card_transaction',
        id: transaction.id,
        label: `${merchantName} · ${formatCardTransactionAmount(transaction.amount, isOutgoing, cardProvider, transaction.currency)}`,
      },
    }),
    [
      merchantName,
      transaction.amount,
      transaction.currency,
      transaction.id,
      postedDate,
      isOutgoing,
      cardProvider,
      spendContext,
    ],
  );

  const handleExplorerPress = useCallback(() => {
    if (explorerUrl) Linking.openURL(explorerUrl);
  }, [explorerUrl]);

  const handleSweepPress = useCallback(() => {
    if (sweepUrl) Linking.openURL(sweepUrl);
  }, [sweepUrl]);

  const handleRefundPress = useCallback(() => {
    if (refundUrl) Linking.openURL(refundUrl);
  }, [refundUrl]);

  // To the other half of a refund: the purchase from its refund, and back.
  const openLinkedTransaction = useCallback(
    (id: string | undefined) => {
      if (id) router.push(`/activity/card-${id}`);
    },
    [router],
  );

  const handleLocationPress = useCallback(() => {
    if (!merchantPlace) return;
    Linking.openURL(getCardMerchantMapsUrl(merchantPlace, transaction.merchant_name));
  }, [merchantPlace, transaction.merchant_name]);

  const cashbackInfo = getCashbackAmount(transaction.id, cashbacks);
  const cashback = useMemo(
    () => cashbacks?.find(row => row.transactionId === transaction.id),
    [cashbacks, transaction.id],
  );
  // Cashback is earned on the part paid from the balance only: card credit
  // earns none, so the cashback card measures against what the balance paid.
  const purchaseUsd = useMemo(
    () => cashbackBaseUsd(getTransactionUsdAmount(transaction), transaction.card_credit),
    [transaction],
  );
  const localDetails = transaction.local_transaction_details;

  // The bucket Insights files this purchase under, so the Category row can use
  // its colour, icon and name (Figma 27737:3692) and open it there. Subscription
  // cashback makes it a subscription whatever the MCC says, as Insights does.
  const spendingCategory = useMemo(
    () =>
      getSpendingCategory(
        transaction,
        cashback?.type === CashbackType.SubscriptionDiscount
          ? new Set([transaction.id])
          : undefined,
      ),
    [transaction, cashback?.type],
  );
  // "Other" says less than the issuer's own, more specific label, so a purchase
  // Insights can't place keeps that label beside the grey Other icon.
  const categoryLabel =
    spendingCategory === 'other' ? merchantCategory : SPENDING_CATEGORIES[spendingCategory].label;
  const handleCategoryPress = useCallback(() => {
    router.push({
      pathname: '/activity/insights',
      params: {
        month: getMonthKey(getSpendTimestamp(transaction)),
        category: spendingCategory,
      },
    });
  }, [router, transaction, spendingCategory]);

  /**
   * The chip under the amount, and the only place this screen reports status.
   *
   * It answers one question — is anything about this purchase still in flight?
   * — which is why there is no Status row in the card below: once the charge
   * has posted and the cashback has been paid, there is nothing to report, and
   * a row reading "Confirmed" on a settled receipt is a fact nobody came for.
   *
   * A cashback still in escrow keeps the chip up. The amount beside it is a
   * projection until it pays, and the chip is what says so — which is what lets
   * the cashback row itself just name the figure.
   */
  const statusPill = useMemo((): { label: string; tone: ActivityStatusTone } | null => {
    // A declined charge never happened, and a reversed one was undone. Both are
    // terminal, so neither is "pending" — and both change what every figure
    // above the chip means.
    if (isDeclined) return { label: 'Declined', tone: 'danger' };
    if (isReversed) return { label: 'Reversed', tone: 'danger' };
    // Terminal too. A refund has landed by the time it has a row, and a purchase
    // that was refunded has nothing left in flight that matters more: without
    // this a refund read as one more purchase, and a refunded one as unrefunded.
    if (refundLabel) return { label: refundLabel, tone: 'neutral' };

    // `approved` is authorized but not yet posted. Cashback is settled once it
    // has actually paid; a transaction that earned none has nothing to wait for.
    // An ineligible purchase is settled the moment it is recorded — nothing is
    // coming, so a chip promising otherwise would never clear.
    const isSpendSettled = !isApproved;
    const isCashbackSettled = !cashbackInfo || cashbackInfo.isPaid || cashbackInfo.isIneligible;

    return isSpendSettled && isCashbackSettled ? null : { label: 'Pending', tone: 'neutral' };
  }, [cashbackInfo, isApproved, isDeclined, isReversed, refundLabel]);

  const merchantRows = useMemo(
    () =>
      [
        {
          key: 'from',
          label: <Label>{isRefund ? 'Refunded to' : 'Sent from'}</Label>,
          value: (
            <View className="flex-row items-center gap-2">
              <CreditCard size={20} color="#FFFFFF" />
              <Value>{cardLabel}</Value>
            </View>
          ),
        },
        // What the merchant actually charged, in their own currency — the figure
        // the user will recognise from the till, against the dollars they were
        // billed at the top of this screen. Up here with the other facts about
        // the charge rather than alone in the card below.
        localDetails?.amount &&
          localDetails.currency && {
            key: 'local-amount',
            label: <Label>Charged in</Label>,
            value: (
              <Value>
                {localDetails.amount} {localDetails.currency.toUpperCase()}
              </Value>
            ),
          },
        merchantPlace && {
          key: 'location',
          label: <Label>Location</Label>,
          // The design draws this like any other value, so the tap is left
          // undecorated rather than turned into a link: nothing is lost if it
          // goes unnoticed, and an underline here would read as the only
          // navigable row in a card of plain facts.
          value: (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`Open ${merchantPlace.address} in Google Maps`}
              onPress={handleLocationPress}
              className="active:opacity-70 web:hover:opacity-80"
            >
              <Value>{merchantPlace.label}</Value>
            </Pressable>
          ),
        },
        categoryLabel && {
          key: 'category',
          label: <Label>Category</Label>,
          // Insights' own tile and name, with a chevron: unlike Location, this
          // row is meant to be noticed as a way into Insights.
          value: (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`See ${categoryLabel} in Insights`}
              onPress={handleCategoryPress}
              className="flex-row items-center gap-2 active:opacity-70 web:hover:opacity-80"
            >
              <CategoryIcon category={spendingCategory} size={26} />
              <Value>{categoryLabel}</Value>
              <ChevronRight size={16} color="rgba(255, 255, 255, 0.5)" />
            </Pressable>
          ),
        },
      ].filter(Boolean) as { key: string; label: React.ReactNode; value: React.ReactNode }[],
    [
      isRefund,
      cardLabel,
      localDetails,
      merchantPlace,
      handleLocationPress,
      categoryLabel,
      spendingCategory,
      handleCategoryPress,
    ],
  );

  const rows = useMemo(() => {
    // No cashback rows: the cashback has a card of its own. See `CashbackDetailsCard`.
    const allRows = [
      // No Status row: the chip under the amount carries it, and says it louder
      // than a row in a card of plain facts can. See `statusPill`.
      isDeclined &&
        declineReason && {
          key: 'reason',
          label: <Label>Reason</Label>,
          // Wraps rather than truncates — a decline reason is the one value on
          // this screen the user has to read in full. No size of its own: it
          // used to step down from `text-lg` to `text-base`, and now every value
          // on the card is already the 16px that step was reaching for.
          value: <Value className="max-w-[60%] text-right">{declineReason}</Value>,
        },
      // The purchase this refund gave money back for, one tap away. Its amount
      // and date when the list already has it, which it usually does: the two
      // rows come from the same issuer record and arrive on the same page.
      isRefund &&
        refundedPurchaseId && {
          key: 'refund-for',
          label: <Label>Refund for</Label>,
          value: (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Open the purchase this refund was for"
              onPress={() => openLinkedTransaction(refundedPurchaseId)}
              className="flex-row items-center gap-1 active:opacity-70 web:hover:opacity-80"
            >
              <Value>
                {refundedPurchase
                  ? [
                      formatCardTransactionAmount(
                        refundedPurchase.amount,
                        isOutgoingCardTransaction(refundedPurchase),
                        cardProvider,
                        refundedPurchase.currency,
                      ),
                      // The amount alone when the date is missing or malformed:
                      // `format` throws on an invalid date.
                      refundedPurchaseDate && format(refundedPurchaseDate, 'MMM d'),
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Original purchase'}
              </Value>
              <ChevronRight size={16} color="rgba(255, 255, 255, 0.5)" />
            </Pressable>
          ),
        },
      // A refund the issuer folded into this transaction rather than sending as
      // its own (Wirex). Once the refund has a row of its own this opens it;
      // before, the amount above was net of it, and this row is what explained
      // why the figure disagreed with the receipt in the user's hand.
      transaction.refunded_amount && {
        key: 'refunded',
        label: <Label>Refunded</Label>,
        value: refundRowId ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Open the refund"
            onPress={() => openLinkedTransaction(refundRowId)}
            className="flex-row items-center gap-1 active:opacity-70 web:hover:opacity-80"
          >
            <Value className="text-brand">
              {formatCardAmount(transaction.refunded_amount, cardProvider, transaction.currency)}
            </Value>
            <ChevronRight size={16} color="rgba(255, 255, 255, 0.5)" />
          </Pressable>
        ) : (
          <Value className="text-brand">
            {formatCardAmount(transaction.refunded_amount, cardProvider, transaction.currency)}
          </Value>
        ),
      },
      // The three figures that make a short refund explainable.
      //
      // Only shown when something was actually withheld. A refund that paid in
      // full needs no arithmetic — the amount above already is the amount — and
      // printing "Cashback returned: $0.00" on it would invent a concern the
      // cardholder did not have.
      refundLeg?.cashback_deducted_usd
        ? {
            key: 'refund-cashback',
            // Not green. Every other cashback figure on this screen is money
            // coming to the user; this one is going back, and colouring it like
            // a gain would misread at a glance — which on a figure that makes a
            // refund smaller is the one thing worth getting right.
            label: (
              <View className="flex-row items-center gap-1.5">
                <CashbackDiamondIcon size={14} />
                <Text className={cn(ROW_TEXT, 'font-medium text-white/70')}>Cashback returned</Text>
              </View>
            ),
            value: (
              <Value>
                -{formatCardAmount(String(refundLeg.cashback_deducted_usd), cardProvider, 'USD')}
              </Value>
            ),
            caption: (
              <Text className="mt-2 text-[13px] leading-4 text-white/50">
                {refundLeg.note ?? 'The cashback this purchase earned was returned with the refund'}
              </Text>
            ),
          }
        : null,
      refundLeg?.cashback_deducted_usd
        ? {
            key: 'refund-paid',
            label: (
              <Label>{refundLeg.status === 'paid' ? 'Refunded to you' : 'Refund on its way'}</Label>
            ),
            value: (
              <Value className="text-brand">{formatCardRefundPaid(refundLeg, cardProvider)}</Value>
            ),
          }
        : null,
      // The one fee with a row. It is taken in the same movement as the purchase,
      // so nothing else here would explain it.
      purchaseFee && {
        key: 'purchase-fee',
        label: (
          <Label>
            {`${isCreditFee ? 'Credit fee' : 'Card payment fee'} (${formatCardFeeRate(purchaseFee.percentage)})`}
          </Label>
        ),
        value: <Value>${Number(purchaseFee.amount).toFixed(2)}</Value>,
        caption: (
          <Text className="mt-2 text-[13px] leading-4 text-white/50">
            {isCreditFee
              ? 'Added to what you borrowed, on top of the amount above'
              : 'Charged on top of the amount above'}
          </Text>
        ),
      },
      // No FX fee row. An FX fee is swept as its own charge rather than folded
      // into this purchase, so it is a movement in its own right and not a term
      // of the figure at the top of this screen — which is what a row in among
      // these made it look like.
      // What the purchase actually cost the user in their own asset. The figure
      // above is what the merchant charged; this is what left the wallet to
      // cover it, and the two are in different units.
      spend?.so_usd_amount && {
        key: 'sousd-paid',
        label: <Label>Paid with</Label>,
        value: <Value>{formatNumber(Number(spend.so_usd_amount), 4)} soUSD</Value>,
      },
      spend?.so_usd_rate !== undefined && {
        key: 'sousd-rate',
        label: <Label>soUSD price</Label>,
        value: <Value>${formatNumber(spend.so_usd_rate, 4)}</Value>,
      },
    ].filter(Boolean) as DetailRow[];

    return allRows;
  }, [
    isDeclined,
    cardProvider,
    spend,
    purchaseFee,
    isCreditFee,
    transaction.currency,
    declineReason,
    transaction.refunded_amount,
    refundLeg,
    isRefund,
    refundedPurchaseId,
    refundedPurchase,
    refundedPurchaseDate,
    refundRowId,
    openLinkedTransaction,
  ]);

  const onChainRows = useMemo(
    () =>
      [
        sweepUrl &&
          sweepHash && {
            key: 'sweep',
            label: <Label>Spend transaction</Label>,
            value: (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="View spend transaction on the block explorer"
                onPress={handleSweepPress}
                className="active:opacity-70 web:hover:opacity-80"
              >
                <View className="flex-row items-center gap-1">
                  <Underline textClassName={ROW_VALUE_TEXT} borderColor="rgba(255, 255, 255, 1)">
                    {eclipseAddress(sweepHash)}
                  </Underline>
                  <ArrowUpRight color="white" size={16} />
                </View>
              </Pressable>
            ),
          },
        explorerUrl &&
          txHash && {
            key: 'explorer',
            label: <Label>Card transaction</Label>,
            value: (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="View card transaction on the block explorer"
                onPress={handleExplorerPress}
                className="active:opacity-70 web:hover:opacity-80"
              >
                <View className="flex-row items-center gap-1">
                  <Underline textClassName={ROW_VALUE_TEXT} borderColor="rgba(255, 255, 255, 1)">
                    {eclipseAddress(txHash)}
                  </Underline>
                  <ArrowUpRight color="white" size={16} />
                </View>
              </Pressable>
            ),
          },
        // Refunds return money to the wallet and have a separate transaction.
        refundUrl &&
          refundLeg?.tx_hash && {
            key: 'refund-tx',
            label: <Label>Refund transaction</Label>,
            value: (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="View refund transaction on the block explorer"
                onPress={handleRefundPress}
                className="active:opacity-70 web:hover:opacity-80"
              >
                <View className="flex-row items-center gap-1">
                  <Underline textClassName={ROW_VALUE_TEXT} borderColor="rgba(255, 255, 255, 1)">
                    {eclipseAddress(refundLeg.tx_hash)}
                  </Underline>
                  <ArrowUpRight color="white" size={16} />
                </View>
              </Pressable>
            ),
          },
      ].filter(Boolean) as DetailRow[],
    [
      txHash,
      explorerUrl,
      handleExplorerPress,
      sweepUrl,
      sweepHash,
      handleSweepPress,
      refundLeg,
      refundUrl,
      handleRefundPress,
    ],
  );

  return (
    <PageLayout desktopOnly>
      <View className="mx-auto w-full max-w-lg flex-1 gap-6 px-4 py-8 pb-32 md:py-12">
        {/* The merchant is the title (Figma 21287:5858) — on a card transaction
            it is the one thing that identifies which purchase this is, and
            "Transaction details" was a heading the whole screen already implied. */}
        <Back title={merchantName} className="text-xl md:text-2xl" />

        <View className="items-center gap-4">
          {/* The card glyph, not the merchant's initial (Figma 21287:5884). The
              same icon the activity row leads with, so a tapped row and the
              screen it opens agree — and an initial said nothing the title above
              does not already say in full. */}
          <CardActivityIcon transaction={transaction} size={75} />

          <View className="items-center gap-1">
            <Text className={cn('text-2xl font-bold', isRefund ? 'text-brand' : 'text-white')}>
              {formatCardTransactionAmount(
                transaction.amount,
                isOutgoing,
                cardProvider,
                transaction.currency,
              )}
            </Text>
            {/* No "≈": the figure now carries a sign, and "≈ -$31.46" reads as
                two operators. The activity row shows the conversion bare too. */}
            {usdEquivalent && <Text className="text-base text-white/50">{usdEquivalent}</Text>}
            {/* Figma 29602:14103: said under the amount, because it changes
                what the amount cost the balance. The split is in its own card. */}
            {cardCredit && <Text className="text-base text-white/70">Paid with card bonus</Text>}
            <Text className="text-base text-white/70">{format(postedDate, CARD_DATE_FORMAT)}</Text>
            {/* Status reads as a chip, the same one the activity row uses
                (Figma 24781:7724 / 24781:7993), rather than as one more fact in
                the detail card below. It changes what every figure above it
                means — a declined charge never left the account — so it belongs
                beside them, not in a list of properties the user has to read to
                find out the purchase never happened. A decline's reason still
                gets its own row. */}
            {statusPill && (
              // `self-center` overrides the pill's own `self-start`: on a row it
              // hangs off the merchant's left edge, here it sits under a centred
              // amount.
              <ActivityStatusPill
                label={statusPill.label}
                tone={statusPill.tone}
                className="mt-1 self-center"
              />
            )}
          </View>
        </View>

        {/* Above the details (Figma 28823:9338): on a payment declined for want of
            funds, the gap and the fix are what the cardholder came here for. */}
        {isNotEnoughToPay && <NotEnoughToPayCard transaction={transaction} />}
        <DetailCard rows={merchantRows} />
        {cardCredit && <CardCreditDetailsCard credit={cardCredit} />}
        {/* No cashback card for an excluded purchase: it earns nothing, and the
            receipt reads like any purchase with no cashback rather than
            calling attention to it. The activity row hides its label too. */}
        {cashbackInfo && !cashbackInfo.isIneligible && (
          <CashbackDetailsCard
            info={cashbackInfo}
            cashback={cashback}
            purchaseUsd={purchaseUsd}
            isPendingCharge={isApproved}
          />
        )}
        <DetailCard rows={rows} />
        <DetailCard rows={onChainRows} />
        <ContactSupportCard transactionContext={transactionContext} />
      </View>
    </PageLayout>
  );
});

/**
 * A card transaction whose details neither source will give us.
 *
 * The issuer does not serve a single-transaction read for every row it puts in
 * the feed, and the feed itself can be a page too short or a request too far.
 * The user still tapped a purchase they can see on their statement, so this
 * stays the purchase's own screen rather than becoming an error page about it —
 * with the merchant, the figure and the date left out rather than invented,
 * because a made-up amount on a card transaction is worse than a missing one.
 */
const UnknownCardTransaction = memo(function UnknownCardTransaction({
  clientTxId,
}: {
  clientTxId: string;
}) {
  const transactionContext = useMemo<SupportDrawerRequest>(
    () => ({
      chatMessage: `Question about card transaction:\n\nTransaction ID: ${clientTxId}\nThe app cannot load its details.\n\nMy question: `,
      context: {
        kind: 'card_transaction',
        id: clientTxId.replace(/^card-/, ''),
        label: 'A card purchase the app could not load',
      },
    }),
    [clientTxId],
  );

  return (
    <PageLayout desktopOnly>
      <View className="mx-auto w-full max-w-lg flex-1 gap-6 px-4 py-8 pb-32 md:py-12">
        <Back title="Card transaction" className="text-xl md:text-2xl" />

        <View className="items-center gap-4">
          <CardActivityIcon
            transaction={{ category: CardTransactionCategory.PURCHASE, currency: '' }}
            size={75}
          />

          <View className="items-center gap-1">
            <Text className="text-center text-base text-white/70">
              We could not load the details of this purchase. Support can look it up for you.
            </Text>
            <Text className="text-sm text-white/40">{eclipseAddress(clientTxId)}</Text>
          </View>
        </View>

        <ContactSupportCard transactionContext={transactionContext} />
      </View>
    </PageLayout>
  );
});

export default function ActivityDetail() {
  const { clientTxId } = useLocalSearchParams<{ clientTxId: string }>();
  const { cancelOnchainWithdraw } = useCancelOnchainWithdraw();
  const [currentTime, setCurrentTime] = useState(minutesToSeconds(5));
  const { cachedActivities, isLoading: isActivitiesLoading } = useActivity();
  const { provider: cardProvider } = useCardProvider();

  const activity = useMemo(
    () =>
      cachedActivities.find(
        a => a.clientTxId === clientTxId || a.hash === clientTxId || a.userOpHash === clientTxId,
      ),
    [cachedActivities, clientTxId],
  );

  // Check if this is a card transaction
  const isCardTransaction = clientTxId?.startsWith('card-');
  const cardTxId = isCardTransaction ? clientTxId.replace('card-', '') : null;

  // Fetch card transaction from API
  // Kept current by the realtime client, which re-reads it when the issuer
  // reports a change to this transaction (see lib/realtime).
  const { data: cardTransaction, isLoading: isCardTransactionLoading } = useQuery({
    queryKey: cardTransactionQueryKey(cardTxId),
    queryFn: () => withRefreshToken(() => getCardTransaction(cardTxId!)),
    enabled: !!cardTxId,
  });

  // The feed row, for the transactions the issuer will not serve on their own —
  // a declined Wirex purchase 404s the single-activity read, and this screen
  // used to answer that with "Transaction … not found" about a transaction the
  // user was looking at a tap earlier. The row carries the merchant, amount,
  // currency, status and decline reason, which is everything below except the
  // fees and our own ledger's view. It can also carry an on-chain hash omitted
  // by the detail response, so preserve those fields for the same transaction.
  const { transaction: listCardTransaction, isFetching: isCardListFetching } =
    useCardTransactionFromList(cardTxId, {
      fetchIfMissing: !!cardTxId && !cardTransaction && !isCardTransactionLoading,
    });

  const cardTransactionDetail = useMemo(
    () => mergeCardTransactionDetails(cardTransaction, listCardTransaction),
    [cardTransaction, listCardTransaction],
  );

  // Fetch from backend if not found in cache (fallback for activities not yet loaded)
  const {
    data: backendActivity,
    isLoading: isBackendLoading,
    isError: isBackendError,
  } = useQuery({
    queryKey: ['activity-event', clientTxId],
    queryFn: () => withRefreshToken(() => fetchActivityEvent(clientTxId)),
    enabled: !activity && !isActivitiesLoading && !!clientTxId && !isCardTransaction,
  });

  const finalActivity = activity || backendActivity;

  // A savings deposit shows once in the feed, as its deposit row; the shares it minted and the
  // vault transaction are on the backend's `_savings` row, which the feed folds away. Read from the
  // cached list, or fetched once when the screen was opened without it.
  const cachedSavingsSibling = useMemo(
    () => (finalActivity ? findSavingsSibling(finalActivity, cachedActivities) : undefined),
    [finalActivity, cachedActivities],
  );
  const mayHaveSavingsSibling =
    finalActivity?.type === TransactionType.DEPOSIT &&
    !!finalActivity.clientTxId &&
    !finalActivity.clientTxId.endsWith('_savings') &&
    !/^(direct_deposit_|blockscout_|webhook_)/.test(finalActivity.clientTxId);
  const { data: fetchedSavingsSibling } = useQuery({
    queryKey: ['activity-event', `${finalActivity?.clientTxId}_savings`],
    queryFn: () =>
      withRefreshToken(() => fetchActivityEvent(`${finalActivity!.clientTxId}_savings`)),
    enabled: mayHaveSavingsSibling && !cachedSavingsSibling && !isActivitiesLoading,
    retry: false,
  });
  const savingsSibling = cachedSavingsSibling ?? fetchedSavingsSibling;

  // Poll blockchain for receipt when activity is stuck at PROCESSING
  useTransactionReceiptPolling(finalActivity);

  // Check if backend query should be loading but hasn't started yet. Not once
  // it has failed: `fetchActivityEvent` throws on any failed response (offline,
  // or a row the backend does not have yet), and a screen opened from a push
  // with nothing cached would otherwise spin for good instead of reaching
  // "Transaction not found", which explains and offers support.
  const isBackendQueryPending =
    !activity &&
    !isActivitiesLoading &&
    !!clientTxId &&
    !isCardTransaction &&
    !backendActivity &&
    !isBackendError;
  const isAnyLoading =
    isActivitiesLoading ||
    isBackendLoading ||
    isCardTransactionLoading ||
    isCardListFetching ||
    isBackendQueryPending;

  const isDeposit = finalActivity?.type === TransactionType.DEPOSIT;
  const chainId = finalActivity?.chainId;
  const isEthereum = chainId === mainnet.id;
  const symbolLower = finalActivity?.symbol?.toLowerCase();
  const metaInput = finalActivity?.metadata?.inputToken?.toLowerCase();
  const metaOutput = finalActivity?.metadata?.outputToken?.toLowerCase();
  const isFuseVaultDepositSymbol = (s?: string) => s === 'wfuse' || s === 'sofuse' || s === 'fuse';
  const isFuseChain = Number(chainId) === 122;
  const isSoFuseOnFuse =
    isFuseChain &&
    (isFuseVaultDepositSymbol(symbolLower) ||
      isFuseVaultDepositSymbol(metaInput) ||
      isFuseVaultDepositSymbol(metaOutput));
  // soEURC, soFUSE and stock vault deposits are a single teller call on Base, like soFUSE's on Fuse.
  const isSoEurcOnBase =
    Number(chainId) === base.id &&
    (symbolLower === 'eurc' ||
      (isSoFuseBaseConfigured &&
        (isFuseVaultDepositSymbol(symbolLower) ||
          isFuseVaultDepositSymbol(metaInput) ||
          isFuseVaultDepositSymbol(metaOutput))) ||
      symbolLower === 'soeurc' ||
      symbolLower === 'soeur' ||
      !!getStockVaultByStockSymbol(symbolLower) ||
      !!getStockVaultByShareSymbol(symbolLower));

  const createdAt = useMemo(
    () => (finalActivity?.timestamp ? new Date(Number(finalActivity.timestamp) * 1000) : null),
    [finalActivity?.timestamp],
  );

  const isFund = finalActivity?.type === TransactionType.FUND;

  /**
   * Wirex SEPA/ACH movements on the user's virtual account. They settle at the
   * bank, not on chain, so none of the address/hash/explorer rows below apply —
   * without the bank rows this screen would show a lone "Status".
   */
  const isWirexBank =
    finalActivity?.type === TransactionType.WIREX_BANK_DEPOSIT ||
    finalActivity?.type === TransactionType.WIREX_BANK_PAYOUT;

  const estimatedDurationSeconds = useMemo(() => {
    if (isFund) return minutesToSeconds(2);
    if (isEthereum) return minutesToSeconds(5);
    if (isSoFuseOnFuse || isSoEurcOnBase) return minutesToSeconds(2);
    return minutesToSeconds(20);
  }, [isFund, isEthereum, isSoFuseOnFuse, isSoEurcOnBase]);

  useEffect(() => {
    if (!finalActivity || !(isDeposit || isFund) || !createdAt) return;

    const elapsedSeconds = Math.floor((Date.now() - createdAt.getTime()) / 1000);
    setCurrentTime(Math.max(0, estimatedDurationSeconds - elapsedSeconds));
  }, [finalActivity, isDeposit, isFund, createdAt, estimatedDurationSeconds]);

  const transactionDetails = finalActivity ? TRANSACTION_DETAILS[finalActivity.type] : null;
  const activityBadge = getActivityBadge(finalActivity?.type);

  // A send or receive says who was on the other side and what it was for, not just "Send USDC.e"
  // — see `lib/utils/transferPresentation`. Contacts only matter for those two types.
  const isTransfer =
    finalActivity?.type === TransactionType.SEND || finalActivity?.type === TransactionType.RECEIVE;
  const contacts = useContactNames({ enabled: isTransfer });
  const poisoningConfig = useAddressPoisoningConfig();
  const { known: knownRecipients } = useKnownRecipients(cachedActivities);
  const displayTitle = finalActivity ? getTransferTitle(finalActivity, contacts) : '';
  const displayAmount = finalActivity
    ? `${formatDecimalAmount(finalActivity.amount, Infinity)} ${formatActivitySymbol(finalActivity.symbol)}`
    : '';
  const transferSummary = finalActivity ? getTransferSummary(finalActivity, contacts) : undefined;

  // A cashback payout has no screen of its own: it is shown in the cashback section of the
  // purchase that earned it (see `lib/utils/cashbackActivity`). The lists never show one, so a
  // link straight to it — an old notification, a support message — opens that purchase instead.
  const router = useRouter();
  const { data: cashbacks } = useCashbacks({
    enabled: finalActivity?.type === TransactionType.RECEIVE,
  });
  const cashbackPurchaseId =
    finalActivity?.type === TransactionType.RECEIVE
      ? getCashbackPurchaseId(finalActivity, cashbacks)
      : undefined;

  useEffect(() => {
    if (cashbackPurchaseId) router.replace(`/activity/card-${cashbackPurchaseId}`);
  }, [cashbackPurchaseId, router]);

  // Report unknown transaction types
  useEffect(() => {
    if (!finalActivity || transactionDetails) return;

    const errorData = {
      clientTxId,
      title: finalActivity.title,
      amount: finalActivity.amount,
      status: finalActivity.status,
      symbol: finalActivity.symbol,
    };

    Sentry.captureException(new Error(`Unknown transaction type: ${finalActivity.type}`), {
      tags: {
        type: 'unknown_transaction_type',
        transaction_type: finalActivity.type,
        screen: 'activity_detail',
      },
      extra: errorData,
    });
  }, [finalActivity, transactionDetails, clientTxId]);

  const isFailed = finalActivity?.status === TransactionStatus.FAILED;
  const isCancelled = finalActivity?.status === TransactionStatus.CANCELLED;
  const isPending = finalActivity?.status === TransactionStatus.PENDING;
  const isDetected = finalActivity?.status === TransactionStatus.DETECTED;
  const isProcessing = finalActivity?.status === TransactionStatus.PROCESSING;
  const isIncoming = transactionDetails?.sign === TransactionDirection.IN;
  // Deposits denominated in a share token, i.e. a mint into savings. soETH was
  // missing here, so soETH deposits rendered as outgoing wallet deposits.
  const isSavingsDeposit =
    isDeposit &&
    (symbolLower === 'sousd' ||
      symbolLower === 'sofuse' ||
      symbolLower === 'soeth' ||
      symbolLower === 'soeurc' ||
      symbolLower === 'soeur');
  const isSuccess = finalActivity?.status === TransactionStatus.SUCCESS;
  const hideSavingsAmount =
    isSavingsDeposit && (isPending || isProcessing || (isSuccess && !finalActivity?.hash));
  // A Base request reads as PROCESSING while it waits in the queue (see
  // useBaseWithdrawRequests), and can be cancelled until it is solved. Only where
  // the request's own queue lets the user cancel it (not soFUSE).
  const isCancelWithdraw =
    finalActivity?.requestId &&
    (isPending || (isProcessing && finalActivity.chainId === base.id)) &&
    !!getCancelWithdrawTarget(finalActivity.symbol, finalActivity.chainId);

  const isBridgeDeposit = finalActivity?.type === TransactionType.BRIDGE_DEPOSIT;
  const isCrossChainSend = finalActivity?.type === TransactionType.CROSS_CHAIN_SEND;
  const crossChainNetwork = isCrossChainSend
    ? CROSS_CHAIN_NETWORKS[Number(finalActivity?.metadata?.dstChainId)]
    : undefined;

  const statusTextColor = useMemo(() => {
    if (isFailed) return 'text-red-400';
    if (isCancelled) return '';
    if (isIncoming || isSavingsDeposit) return 'text-brand';
    return '';
  }, [isFailed, isCancelled, isIncoming, isSavingsDeposit]);

  const statusSign = useMemo(() => {
    if (isFailed) return TransactionDirection.FAILED;
    if (isCancelled) return TransactionDirection.CANCELLED;
    if (isDeposit) return isSavingsDeposit ? TransactionDirection.IN : TransactionDirection.FAILED;
    return transactionDetails?.sign ?? '';
  }, [isFailed, isCancelled, isDeposit, isSavingsDeposit, transactionDetails?.sign]);

  const description = useMemo(() => {
    if (finalActivity?.type === TransactionType.CARD_WITHDRAWAL) {
      return `${toTitleCase(finalActivity?.metadata?.destination || 'savings')} account`;
    }
    if (isDeposit && finalActivity?.status === TransactionStatus.SUCCESS) {
      return 'Complete';
    }
    if (!finalActivity) return 'Unknown';
    return (
      getTransferCategory(finalActivity) ??
      getTransactionCategory(finalActivity.type, finalActivity.title) ??
      'Unknown'
    );
  }, [finalActivity, isDeposit]);

  const tokenIcon = useMemo(
    () => (finalActivity ? getTokenIcon({ tokenSymbol: finalActivity.symbol, size: 75 }) : null),
    [finalActivity],
  );

  const handleCancelWithdraw = useCallback(async () => {
    if (!isCancelWithdraw || !finalActivity?.requestId) return;
    await cancelOnchainWithdraw(
      finalActivity.requestId,
      finalActivity.symbol,
      finalActivity.chainId,
    );
  }, [
    isCancelWithdraw,
    finalActivity?.requestId,
    finalActivity?.symbol,
    finalActivity?.chainId,
    cancelOnchainWithdraw,
  ]);

  const handleExplorerPress = useCallback(() => {
    if (finalActivity?.url) Linking.openURL(finalActivity.url);
  }, [finalActivity?.url]);

  // What a savings deposit added, from its `_savings` row (which the feed folds into this one):
  // the shares and the vault transaction. Only once that row has its hash: until then its amount
  // is the money put in, not the shares. From the decimal string, never a float.
  const savingsRows = useMemo(() => {
    if (!savingsSibling?.hash) return [];
    const { amount, url, hash, symbol } = savingsSibling;
    return [
      amount && {
        key: 'shares',
        label: <Label>Added to savings</Label>,
        value: (
          <Value>
            {formatDecimalAmount(amount, 6)} {formatActivitySymbol(symbol)}
          </Value>
        ),
      },
      url && {
        key: 'savings-explorer',
        label: <Label>Savings transaction</Label>,
        value: (
          <Pressable
            onPress={() => {
              Linking.openURL(url).catch(() =>
                Toast.show({
                  type: 'error',
                  text1: 'Could not open the savings transaction',
                  text2: 'Please try again',
                }),
              );
            }}
            className="hover:opacity-70"
          >
            <View className="flex-row items-center gap-1">
              <Underline textClassName={ROW_VALUE_TEXT} borderColor="rgba(255, 255, 255, 1)">
                {eclipseAddress(hash)}
              </Underline>
              <ArrowUpRight color="white" size={16} />
            </View>
          </Pressable>
        ),
      },
    ].filter(Boolean) as DetailRow[];
  }, [savingsSibling]);

  const rows = useMemo(() => {
    if (!finalActivity) return [];

    const { fromAddress, toAddress, status, metadata, url, hash } = finalActivity;
    const wirexDepositFee =
      finalActivity.type === TransactionType.WIREX_BANK_DEPOSIT
        ? readBankDepositFee(metadata)
        : null;
    // Solid's fee on an Apple Pay / Google Pay top-up: the row's amount is
    // what arrived, so the whole top-up and the fee say where the rest went.
    const walletTopUpFee =
      finalActivity.type === TransactionType.WIREX_WALLET_TOPUP
        ? readWalletTopUpActivityFee(metadata)
        : null;

    // The other side of a plain send or receive, when nothing names it yet: offer to save it, so
    // this row and every other transfer with that address read "Sent to Alice" from then on.
    const counterparty =
      finalActivity.type === TransactionType.RECEIVE
        ? fromAddress
        : finalActivity.type === TransactionType.SEND
          ? toAddress
          : undefined;
    // Not the zero address (a mint's sender, which names no one) nor Solid's bridge contract
    // (sending to it is always refused): neither is a contact to save.
    // Nor the recipient of a send the app did not make (an indexer row: a poisoner's zero-value
    // `transferFrom` reads as the user's own send) unless the app has also paid it, nor an address
    // that only looks like someone the user pays: saving either would make it trusted.
    const isUnverifiedSend =
      finalActivity.type === TransactionType.SEND &&
      isIndexerActivity(finalActivity) &&
      !knownRecipients.has(counterparty?.toLowerCase() ?? '');
    const canSaveContact =
      !!counterparty &&
      isEvmAddress(counterparty) &&
      !isAddressEqual(counterparty, zeroAddress) &&
      !isBridgePaymasterAddress(counterparty) &&
      !contacts.has(counterparty.toLowerCase()) &&
      !isUnverifiedSend &&
      !findImitatedAddress(
        counterparty,
        knownRecipients,
        poisoningConfig.lookalikePrefixLength,
        poisoningConfig.lookalikeSuffixLength,
      );

    return [
      fromAddress && {
        key: 'from',
        label: <Label>Sent from</Label>,
        value: (
          <View className="flex-row items-center gap-1">
            <Value>{formatAddress(fromAddress, poisoningConfig)}</Value>
            <CopyToClipboard text={fromAddress} />
            {canSaveContact && counterparty === fromAddress && (
              <SaveContactButton address={fromAddress} />
            )}
          </View>
        ),
      },
      toAddress && {
        key: 'to',
        label: <Label>Recipient</Label>,
        value: (
          <View className="flex-row items-center gap-1">
            <Value>{formatAddress(toAddress, poisoningConfig)}</Value>
            <CopyToClipboard text={toAddress} />
            {canSaveContact && counterparty === toAddress && (
              <SaveContactButton address={toAddress} />
            )}
          </View>
        ),
      },
      status && {
        key: 'status',
        label: <Label>Status</Label>,
        // Held on our side until our payout wallet is topped up, then sent by
        // itself: pending, as the list row says, not "Processing".
        value: (
          <Value>
            {status === TransactionStatus.PROCESSING && isPayoutAwaitingFunds(metadata)
              ? 'Pending'
              : toTitleCase(status)}
          </Value>
        ),
        // A bank deposit's payout sends a push and an email the moment it
        // lands, so the row says so rather than leave the user checking back.
        // A caption, on its own line, so it never crowds the Status label on a
        // narrow screen or with large text.
        caption:
          status === TransactionStatus.PROCESSING &&
          isPayoutAwaitingFunds(metadata) &&
          finalActivity.type === TransactionType.WIREX_BANK_DEPOSIT ? (
            <Text className="mt-2 text-[13px] leading-4 text-white/50">
              {"We'll notify you when it's in your balance"}
            </Text>
          ) : undefined,
      },
      isCrossChainSend &&
        crossChainNetwork && {
          key: 'receive-on',
          label: <Label>Receive on</Label>,
          value: (
            <View className="flex-row items-center gap-2">
              <Image
                source={getAsset(NETWORK_ICONS[crossChainNetwork.key])}
                style={{ width: 18, height: 18, borderRadius: 9 }}
              />
              <Value>{crossChainNetwork.name}</Value>
            </View>
          ),
        },
      isCrossChainSend &&
        metadata?.dstTxHash && {
          key: 'destination-tx',
          label: <Label>Destination transaction</Label>,
          value: (
            <Pressable
              onPress={() => {
                if (metadata.dstExplorerUrl) Linking.openURL(metadata.dstExplorerUrl as string);
              }}
              disabled={!metadata.dstExplorerUrl}
              className="hover:opacity-70"
            >
              <View className="flex-row items-center gap-1">
                <Underline textClassName={ROW_VALUE_TEXT} borderColor="rgba(255, 255, 255, 1)">
                  {eclipseAddress(metadata.dstTxHash as string)}
                </Underline>
                {metadata.dstExplorerUrl ? <ArrowUpRight color="white" size={16} /> : null}
              </View>
            </Pressable>
          ),
        },
      isWirexBank &&
        metadata?.rail && {
          key: 'rail',
          label: <Label>Method</Label>,
          value: <Value>{metadata.rail as string}</Value>,
        },
      isWirexBank &&
        (metadata?.counterpartyName || metadata?.counterpartyAccountLast4) && {
          key: 'counterparty',
          label: (
            <Label>
              {finalActivity.type === TransactionType.WIREX_BANK_DEPOSIT ? 'From' : 'To'}
            </Label>
          ),
          value: (
            <Value>
              {[
                metadata.counterpartyName,
                // Only the last four are stored — a full IBAN is not needed to
                // recognise the account, and this row is also read by support.
                metadata.counterpartyAccountLast4 && `····${metadata.counterpartyAccountLast4}`,
              ]
                .filter(Boolean)
                .join(' ')}
            </Value>
          ),
        },
      isWirexBank &&
        metadata?.reference && {
          key: 'reference',
          label: <Label>Reference</Label>,
          value: <Value>{metadata.reference as string}</Value>,
        },
      // What the deposit was charged, once the payout priced it — €0.00 on a
      // free one, with why, so the user sees the benefit.
      wirexDepositFee && {
        key: 'fee',
        label: <Label>Fee</Label>,
        value: (() => {
          const line = bankDepositFeeLine(wirexDepositFee);
          return (
            <View className="items-end">
              <Value>{line.value}</Value>
              {line.note ? <Text className="text-xs text-brand">{line.note}</Text> : null}
            </View>
          );
        })(),
      },
      walletTopUpFee && {
        key: 'topup',
        label: <Label>Top-up</Label>,
        value: (
          <Value>
            {formatWalletTopUpMoney(walletTopUpFee.topupAmount, walletTopUpFee.currency)}
          </Value>
        ),
      },
      walletTopUpFee && {
        key: 'fee',
        label: <Label>Fee</Label>,
        value: (() => {
          const line = bankDepositFeeLine(walletTopUpFee);
          return (
            <View className="items-end">
              <Value>{line.value}</Value>
              {line.note ? <Text className="text-xs text-brand">{line.note}</Text> : null}
            </View>
          );
        })(),
      },
      wirexDepositFee?.creditedAmount && {
        key: 'credited',
        label: <Label>You received</Label>,
        value: (
          <Value>
            {wirexDepositFee.creditedAmount} {wirexDepositFee.creditedToken}
          </Value>
        ),
      },
      metadata?.inputAmount &&
        metadata?.inputToken && {
          key: 'paid',
          label: <Label>Paid</Label>,
          value: (
            <Value>
              {metadata.inputAmount} {metadata.inputToken}
            </Value>
          ),
        },
      metadata?.outputAmount &&
        metadata?.outputToken && {
          key: 'received',
          label: <Label>Received</Label>,
          value: (
            <Value>
              {metadata.outputAmount} {metadata.outputToken}
            </Value>
          ),
        },
      ...savingsRows,
      url &&
        hash && {
          key: 'explorer',
          label: <Label>Explorer</Label>,
          value: (
            <Pressable onPress={handleExplorerPress} className="hover:opacity-70">
              <View className="flex-row items-center gap-1">
                <Underline textClassName={ROW_VALUE_TEXT} borderColor="rgba(255, 255, 255, 1)">
                  {eclipseAddress(hash)}
                </Underline>
                <ArrowUpRight color="white" size={16} />
              </View>
            </Pressable>
          ),
        },
      (isDeposit || isFund || isBridgeDeposit) &&
        (isPending || isDetected || isProcessing) && {
          key: 'estimated',
          label: <Label>Estimated time</Label>,
          value: <EstimatedTime currentTime={currentTime} setCurrentTime={setCurrentTime} />,
        },
    ].filter(Boolean) as DetailRow[];
  }, [
    finalActivity,
    contacts,
    poisoningConfig,
    knownRecipients,
    savingsRows,
    isDeposit,
    isFund,
    isBridgeDeposit,
    isCrossChainSend,
    crossChainNetwork,
    isWirexBank,
    isPending,
    isDetected,
    isProcessing,
    currentTime,
    handleExplorerPress,
  ]);

  // --- Deposit progress view (Figma: deposit transaction details) ---
  const isDepositDetail = !!finalActivity && isDepositWithSteps(finalActivity);

  const depositProgressRows = useMemo(
    () => (finalActivity && isDepositDetail ? getDepositProgressRows(finalActivity) : []),
    [finalActivity, isDepositDetail],
  );

  const depositDestination = useMemo(() => {
    if (!finalActivity) return { label: 'Wallet', isCard: false };
    // Diverted below the sponsor minimum: the deposit never reached the
    // originally-intended destination, so say where it actually landed.
    if (finalActivity.status === TransactionStatus.TRANSFERRED_TO_SAFE) {
      return { label: 'Safe', isCard: false };
    }
    if (finalActivity.metadata?.destinationType === 'RAIN_CARD') {
      return { label: 'Card', isCard: true };
    }
    // Not `isSavingsDeposit`: that is symbol-based (it also gates hiding the
    // amount until a mint lands), and a savings direct deposit is denominated in
    // the token that was sent, not in the share token it mints.
    return {
      label: isSavingsDestination(finalActivity) ? 'Savings' : 'Wallet',
      isCard: false,
    };
  }, [finalActivity]);

  const depositStatus = useMemo(() => {
    if (isFailed) return { label: 'Failed', className: 'text-red-400' };
    if (isCancelled) return { label: 'Cancelled', className: 'text-muted-foreground' };
    if (isSuccess) return { label: 'Completed', className: 'text-brand' };
    if (isPending || isDetected || isProcessing) {
      return { label: 'Processing', className: 'text-[#ECDC76]' };
    }
    if (finalActivity?.status === TransactionStatus.TRANSFERRED_TO_SAFE) {
      return { label: 'Sent to Safe', className: 'text-brand' };
    }
    // REFUNDED / EXPIRED and anything added later keep their own wording
    return {
      label: toTitleCase(finalActivity?.status ?? ''),
      className: 'text-muted-foreground',
    };
  }, [
    isFailed,
    isCancelled,
    isSuccess,
    isPending,
    isDetected,
    isProcessing,
    finalActivity?.status,
  ]);

  const depositTransferRows = useMemo(() => {
    if (!finalActivity) return [];

    return [
      finalActivity.fromAddress && {
        key: 'from',
        label: <Label>Sent from</Label>,
        value: (
          <View className="flex-row items-center gap-1">
            <Value>{formatAddress(finalActivity.fromAddress, poisoningConfig)}</Value>
            <CopyToClipboard text={finalActivity.fromAddress} />
          </View>
        ),
      },
      {
        key: 'to',
        label: <Label>Sent to</Label>,
        value: (
          <View className="flex-row items-center gap-2">
            {depositDestination.isCard ? (
              <CreditCard size={18} color="#FFFFFF" />
            ) : (
              <Wallet size={18} color="#FFFFFF" />
            )}
            <Value>{depositDestination.label}</Value>
          </View>
        ),
      },
    ].filter(Boolean) as DetailRow[];
  }, [finalActivity, depositDestination, poisoningConfig]);

  const depositStatusRows = useMemo(() => {
    if (!finalActivity) return [];

    const { url, hash, metadata } = finalActivity;
    const isInProgress = isPending || isDetected || isProcessing;

    return [
      {
        key: 'status',
        label: <Label>Status</Label>,
        value: <Value className={depositStatus.className}>{depositStatus.label}</Value>,
      },
      isInProgress && {
        key: 'estimated',
        label: <Label>Estimated time</Label>,
        value: <EstimatedTime currentTime={currentTime} setCurrentTime={setCurrentTime} />,
      },
      metadata?.inputAmount &&
        metadata?.inputToken && {
          key: 'paid',
          label: <Label>Paid</Label>,
          value: (
            <Value>
              {metadata.inputAmount} {metadata.inputToken}
            </Value>
          ),
        },
      metadata?.outputAmount &&
        metadata?.outputToken && {
          key: 'received',
          label: <Label>Received</Label>,
          value: (
            <Value>
              {metadata.outputAmount} {metadata.outputToken}
            </Value>
          ),
        },
      {
        key: 'fee',
        label: <Label>Fee</Label>,
        value: <Value>No fees</Value>,
      },
      ...savingsRows,
      url &&
        hash && {
          key: 'explorer',
          label: <Label>Explorer</Label>,
          value: (
            <Pressable onPress={handleExplorerPress} className="hover:opacity-70">
              <View className="flex-row items-center gap-1">
                <Underline textClassName={ROW_VALUE_TEXT} borderColor="rgba(255, 255, 255, 1)">
                  {eclipseAddress(hash)}
                </Underline>
                <ArrowUpRight color="white" size={16} />
              </View>
            </Pressable>
          ),
        },
    ].filter(Boolean) as DetailRow[];
  }, [
    finalActivity,
    depositStatus,
    savingsRows,
    isPending,
    isDetected,
    isProcessing,
    currentTime,
    handleExplorerPress,
  ]);

  const transactionContext = useMemo<SupportDrawerRequest | undefined>(() => {
    if (!finalActivity) return undefined;
    const amount = `${statusSign}${displayAmount}`;
    // The title the user is looking at, so the question names the row they tapped.
    return {
      chatMessage: `Question about transaction:\n\nTitle: ${displayTitle}\nAmount: ${amount}\nStatus: ${toTitleCase(finalActivity.status)}\nDate: ${format(Number(finalActivity.timestamp) * 1000, DATE_FORMAT)}\nTransaction ID: ${clientTxId}\n\nMy question: `,
      context: { kind: 'activity', id: clientTxId, label: `${displayTitle} · ${amount}` },
    };
  }, [finalActivity, statusSign, clientTxId, displayTitle, displayAmount]);

  const missingTransactionContext = useMemo<SupportDrawerRequest | undefined>(
    () =>
      clientTxId
        ? {
            chatMessage: `Question about transaction:\n\nTransaction ID: ${clientTxId}\nI cannot open its details in the app.\n\nMy question: `,
            context: {
              kind: 'activity',
              id: clientTxId,
              label: 'A transaction the app could not load',
            },
          }
        : undefined,
    [clientTxId],
  );

  // Show loading if clientTxId is not ready
  if (!clientTxId) {
    return (
      <PageLayout desktopOnly isLoading>
        <View />
      </PageLayout>
    );
  }

  // Card transaction. Rendered as soon as either source has it rather than once
  // the single read settles: the feed row is enough to draw the whole header,
  // and waiting on a read that may never return it is what produced the
  // not-found screen.
  if (isCardTransaction && cardTransactionDetail) {
    return (
      <CardTransactionDetail transaction={cardTransactionDetail} cardProvider={cardProvider} />
    );
  }

  // A cashback payout on its way to the purchase it was earned on — see `cashbackPurchaseId`.
  if (cashbackPurchaseId) {
    return (
      <PageLayout desktopOnly isLoading>
        <View />
      </PageLayout>
    );
  }

  // Loading
  if (!finalActivity && isAnyLoading) {
    return (
      <PageLayout desktopOnly isLoading>
        <View />
      </PageLayout>
    );
  }

  // A card transaction keeps its own screen even with nothing to put on it: the
  // user tapped a purchase that exists — they can see it on the feed, or on
  // their statement — so an error page about it would be the app arguing with
  // them. See `UnknownCardTransaction`.
  if (isCardTransaction) {
    return <UnknownCardTransaction clientTxId={clientTxId} />;
  }

  // Not found. A wallet activity that neither the activity store nor the
  // backend read knows about, which unlike a card transaction means there is
  // genuinely no such transaction to show. A bare title left the user on a
  // screen that named an id and explained nothing, so the id moves into the
  // body and support is one tap away.
  if (!finalActivity) {
    return (
      <PageLayout desktopOnly>
        <View className="mx-auto w-full max-w-lg gap-8 px-4 py-8 md:gap-16 md:py-12">
          <Back title="Transaction not found" />

          <View className="items-center gap-2">
            <Text className="text-center text-base text-white/70">
              We could not load this transaction. It may still be settling — try again from the
              activity list in a moment.
            </Text>
            <Text className="text-center text-sm text-white/40">{eclipseAddress(clientTxId)}</Text>
          </View>

          <SupportSection transactionContext={missingTransactionContext} />
        </View>
      </PageLayout>
    );
  }

  // One day of AI API usage: which keys spent it and the cashback it earns.
  if (finalActivity.type === TransactionType.AI_API_CHARGE) {
    return (
      <PageLayout desktopOnly>
        <View className="mx-auto w-full max-w-lg flex-1 gap-6 px-4 py-8 pb-32 md:py-12">
          <Back title="" />
          <AiApiChargeDetail activity={finalActivity} />
          <SupportSection transactionContext={transactionContext} />
        </View>
      </PageLayout>
    );
  }

  // Deposit: progress-stepper layout
  if (isDepositDetail) {
    const showStepper =
      !isCancelled &&
      finalActivity.status !== TransactionStatus.REFUNDED &&
      finalActivity.status !== TransactionStatus.TRANSFERRED_TO_SAFE &&
      finalActivity.status !== TransactionStatus.EXPIRED;
    const depositSign = isFailed
      ? TransactionDirection.FAILED
      : isCancelled
        ? TransactionDirection.CANCELLED
        : TransactionDirection.IN;

    return (
      <PageLayout desktopOnly isLoading={isAnyLoading}>
        <View className="mx-auto w-full max-w-lg flex-1 gap-6 px-4 py-8 pb-32 md:py-12">
          <Back title={finalActivity.title} className="text-xl md:text-2xl" />

          <View className="items-center gap-4">
            {tokenIcon && (
              <ActivityTokenIcon
                tokenIcon={tokenIcon}
                size={72}
                badge="incoming"
                variant="detail"
              />
            )}

            <View className="items-center gap-1">
              {hideSavingsAmount ? (
                isSuccess && (
                  <Text className="text-lg font-semibold text-muted-foreground">
                    Confirming amount...
                  </Text>
                )
              ) : (
                <Text
                  className={cn(
                    'text-center text-2xl font-bold text-white',
                    isFailed && 'text-red-400',
                  )}
                >
                  {depositSign}
                  {displayAmount}
                </Text>
              )}
              <Text className="text-base text-white/70">
                {format(Number(finalActivity.timestamp) * 1000, CARD_DATE_FORMAT)}
              </Text>
            </View>
          </View>

          {showStepper && depositProgressRows.length > 0 && (
            <DepositStepper rows={depositProgressRows} />
          )}

          <DetailCard rows={depositTransferRows} />
          <DetailCard rows={depositStatusRows} />
          <ContactSupportCard transactionContext={transactionContext} />
        </View>
      </PageLayout>
    );
  }

  return (
    <PageLayout desktopOnly isLoading={isAnyLoading}>
      <View className="mx-auto w-full max-w-lg flex-1 gap-10 px-4 py-8 pb-32 md:py-12">
        <Back title={displayTitle} className="text-xl md:text-3xl" />

        <View className="items-center gap-4">
          {tokenIcon &&
            (activityBadge ? (
              <ActivityTokenIcon
                tokenIcon={tokenIcon}
                size={75}
                badge={activityBadge}
                variant="detail"
              />
            ) : (
              <RenderTokenIcon tokenIcon={tokenIcon} size={75} />
            ))}

          <View className="items-center">
            {hideSavingsAmount ? (
              isSuccess && (
                <Text className="text-lg font-semibold text-muted-foreground">
                  Confirming amount...
                </Text>
              )
            ) : (
              <Text className={cn('text-center text-2xl font-bold', statusTextColor)}>
                {statusSign}
                {displayAmount}
              </Text>
            )}
            <Text className="mt-2 font-semibold text-muted-foreground">{description}</Text>
            <Text className="font-semibold text-muted-foreground">
              {format(Number(finalActivity.timestamp) * 1000, DATE_FORMAT)}
            </Text>
          </View>

          {/* What this transfer was, in a sentence: "UBER refunded a card payment. It was paid
              back into your wallet in USDC.e." */}
          {transferSummary && (
            <Text className="text-center text-base text-white/70">{transferSummary}</Text>
          )}
        </View>

        <View className="rounded-twice bg-card">
          {rows.map((row, index) => (
            <Row
              key={row.key}
              label={row.label}
              value={row.value}
              caption={row.caption}
              isLast={index === rows.length - 1}
            />
          ))}
        </View>

        {isCancelWithdraw && (
          <Button
            onPress={handleCancelWithdraw}
            variant="secondary"
            className="h-14 rounded-xl border-0"
          >
            <X color="white" size={16} />
            <Text className="text-base">Cancel Withdraw</Text>
          </Button>
        )}

        <SupportSection transactionContext={transactionContext} />
      </View>
    </PageLayout>
  );
}
