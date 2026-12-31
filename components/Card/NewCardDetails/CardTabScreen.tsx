import { useCallback, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';

import { BalanceAmount } from '@/components/BalanceHeadline';
import AddToWalletModal from '@/components/Card/AddToWalletModal';
import CardDirectDepositModal from '@/components/Card/CardDirectDepositModal';
import CardSplitNote from '@/components/Card/CardSplitNote';
import CardFuseMigration from '@/components/Card/FuseMigration/CardFuseMigration';
import CardRevealSection from '@/components/Card/NewCardDetails/CardRevealSection';
import ManageCardSheet from '@/components/Card/NewCardDetails/ManageCardSheet';
import BorrowPositionCard from '@/components/Card/NewCardDetails/SpendMode/BorrowPositionCard';
import SpendModeModals from '@/components/Card/NewCardDetails/SpendMode/SpendModeModals';
import { useCardBorrowPositionFigures } from '@/components/Card/NewCardDetails/SpendMode/useCreditModeFigures';
import { useSpendModeFigures } from '@/components/Card/NewCardDetails/SpendMode/useSpendModeFigures';
import RainClosingCardNotice from '@/components/Card/RainSunset/RainClosingCardNotice';
import { RainClosingSheet } from '@/components/Card/RainSunset/RainClosingSheet';
import WirexQuestionnaireNotice from '@/components/Card/WirexQuestionnaire/WirexQuestionnaireNotice';
import HomeBalancePills from '@/components/Home/NewHome/HomeBalancePills';
import HomeRecentActivity from '@/components/Home/NewHome/HomeRecentActivity';
import HomeSpendCashbackTiles from '@/components/Home/NewHome/HomeSpendCashbackTiles';
import PageLayout from '@/components/PageLayout';
import {
  TAB_SUMMARY_ACTION_ROW,
  TAB_SUMMARY_BALANCE_GAP,
  TAB_SUMMARY_LABEL,
  TabSummary,
  TabSummaryActionButton,
  TabSummaryHeadline,
} from '@/components/TabSummary';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { DigitalWalletType } from '@/constants/digital-wallet';
import { path } from '@/constants/path';
import { useActivityRefresh } from '@/hooks/useActivityRefresh';
import { useCardDetails } from '@/hooks/useCardDetails';
import { useCardFreeze } from '@/hooks/useCardFreeze';
import { useCardProvider } from '@/hooks/useCardProvider';
import { useCardSpendableBalanceUSD } from '@/hooks/useCardSpendableBalance';
import { type CardSpendRegistrationSource } from '@/hooks/useCardSpendRegistration';
import { useCustomer } from '@/hooks/useCustomer';
import { useCardDisplayCurrency } from '@/hooks/useMainCurrency';
import { useOpenDepositFlow } from '@/hooks/useOpenDepositFlow';
import { usePortfolio } from '@/hooks/usePortfolio';
import { useWirexThreeDs } from '@/hooks/useWirexThreeDs';
import { CardProvider, CardStatus, type CardStatusResponse, type RewardsTier } from '@/lib/types';
import { formatBalance } from '@/lib/utils';
import {
  canAddFundsToCard,
  canDepositToCard,
  canWithdrawFromCard,
  isCustomerFundsRestricted,
} from '@/lib/utils/cardHelpers';
import { useCardPaneStore } from '@/store/useCardPaneStore';

export default function CardTabScreen({
  cardStatus,
  tier,
}: {
  cardStatus: CardStatusResponse;
  tier: RewardsTier;
}) {
  const isFocused = useIsFocused();
  const {
    data: cardDetails,
    isLoading: isCardLoading,
    isError: isCardError,
    refetchWithBalance,
  } = useCardDetails();
  const freeze = useCardFreeze(cardDetails);
  const { provider } = useCardProvider();
  const { data: customer } = useCustomer();
  const {
    data: spendable,
    isLoading: isSpendableLoading,
    isError: isSpendableError,
  } = useCardSpendableBalanceUSD();
  const { dailyYield } = usePortfolio();
  const { toDisplayAmount, symbol } = useCardDisplayCurrency();
  const figures = useSpendModeFigures();
  const borrowPosition = useCardBorrowPositionFigures(figures);
  const { requests } = useWirexThreeDs();
  const { refetchAll, isRefreshing } = useActivityRefresh();
  const openDeposit = useOpenDepositFlow();
  const closeSpendMode = useCardPaneStore(state => state.closeSpendMode);
  const [isDepositOpen, setIsDepositOpen] = useState(false);
  const [manageSource, setManageSource] = useState<CardSpendRegistrationSource | null>(null);
  const [walletGuide, setWalletGuide] = useState<DigitalWalletType | undefined>();

  useFocusEffect(
    useCallback(
      () => () => {
        setIsDepositOpen(false);
        setManageSource(null);
        setWalletGuide(undefined);
        closeSpendMode();
      },
      [closeSpendMode],
    ),
  );

  const isWirex = provider === CardProvider.WIREX;
  const isBalanceLoading = isCardLoading || (isWirex && isSpendableLoading);
  const available = cardDetails?.balances?.available?.amount;
  const balanceUsd = isWirex ? spendable : available == null ? undefined : Number(available);
  const isBalanceError = isWirex ? isSpendableError : isCardError;
  const displayBalance =
    balanceUsd !== undefined && Number.isFinite(balanceUsd) && !isBalanceError
      ? toDisplayAmount(balanceUsd)
      : undefined;
  const title =
    !isBalanceLoading && displayBalance !== undefined
      ? formatBalance(displayBalance, symbol)
      : null;
  // The tile shows `availableToSpend`, which already reads "—" when the cash it counts is unknown.
  // A failed refresh keeps the cached balances, and the figure with them.
  const tileFigures = isWirex
    ? figures
    : {
        ...figures,
        mode: 'cash' as const,
        canChangeMode: false,
        availableToSpend: title ?? '—',
        isLoading: isBalanceLoading,
      };

  const fundsAccess = {
    isCardFrozen: (cardDetails?.status ?? cardStatus.status) === CardStatus.FROZEN,
    isCustomerRestricted: isCustomerFundsRestricted(customer?.status),
    provider,
  };
  const canAddFunds = provider !== null && canAddFundsToCard(fundsAccess);
  const showManage = useCallback(() => setManageSource('spending_sheet'), []);
  const showSpendSetup = useCallback(() => setManageSource('card_reveal'), []);
  const addFunds = () => {
    if (canDepositToCard(provider)) setIsDepositOpen(true);
    else openDeposit({ source: 'card_tab', buttonText: 'Add Funds' });
  };

  return (
    <PageLayout
      mobileTitle={title}
      mobileHeaderRightAction="card-support"
      onRefresh={Platform.OS !== 'web' ? refetchAll : undefined}
      refreshing={isRefreshing}
      additionalContent={
        isFocused && (
          <>
            {isWirex && <SpendModeModals figures={figures} />}
            <RainClosingSheet />
            {canDepositToCard(provider) && (
              <CardDirectDepositModal isOpen={isDepositOpen} onOpenChange={setIsDepositOpen} />
            )}
            <ManageCardSheet
              isOpen={manageSource !== null}
              onOpenChange={open => setManageSource(open ? 'spending_sheet' : null)}
              source={manageSource ?? 'spending_sheet'}
              onAddToWallet={setWalletGuide}
              canWithdraw={canWithdrawFromCard(fundsAccess)}
              freeze={freeze}
            />
            <AddToWalletModal
              trigger={null}
              isOpen={walletGuide !== undefined}
              initialWallet={walletGuide}
              onOpenChange={open => {
                if (!open) setWalletGuide(undefined);
              }}
            />
          </>
        )
      }
    >
      <View className="w-full gap-6 pb-28">
        <TabSummary
          className={TAB_SUMMARY_BALANCE_GAP}
          headline={
            <TabSummaryHeadline
              label={<Text className={TAB_SUMMARY_LABEL}>Spendable</Text>}
              value={
                isBalanceLoading ? (
                  <Skeleton className="h-[54px] w-52 rounded-xl" />
                ) : displayBalance === undefined ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      void (isWirex
                        ? Promise.all([borrowPosition.refetchGate(), refetchAll()])
                        : refetchWithBalance())
                    }
                  >
                    <Text className="text-brand">Balance unavailable · Retry</Text>
                  </Pressable>
                ) : (
                  <BalanceAmount balance={displayBalance} symbol={symbol} />
                )
              }
              badgeRow={
                !isBalanceLoading && displayBalance !== undefined ? (
                  <HomeBalancePills
                    canHaveCardCredit={false}
                    dailyYield={dailyYield === undefined ? undefined : toDisplayAmount(dailyYield)}
                    yieldSymbol={symbol}
                  />
                ) : null
              }
            />
          }
          actions={
            <View className={TAB_SUMMARY_ACTION_ROW}>
              {canAddFunds && (
                <TabSummaryActionButton
                  label="Add Funds"
                  primary
                  className="flex-1"
                  onPress={addFunds}
                />
              )}
              <TabSummaryActionButton
                label="Manage"
                accessibilityLabel={
                  requests.length > 0 ? `Manage card, ${requests.length} approvals` : 'Manage card'
                }
                className="flex-1"
                onPress={showManage}
                icon={
                  <Image
                    accessible={false}
                    source={require('@/assets/images/card-tab/manage.svg')}
                    style={{ width: 18, height: 18 }}
                  />
                }
                trailing={
                  requests.length > 0 && (
                    <View className="rounded-full bg-brand px-1.5">
                      <Text className="text-xs font-semibold text-black">
                        {requests.length > 9 ? '9+' : requests.length}
                      </Text>
                    </View>
                  )
                }
              />
            </View>
          }
        />

        <View className="px-[18px]">
          <CardRevealSection
            inline
            last4={cardDetails?.card_details?.last_4}
            tier={tier}
            cardholderName={cardDetails?.cardholder_name}
            provider={provider}
            issuingCountryCode={cardDetails?.issuing_country ?? cardStatus.country}
            onRequireSpendSetup={showSpendSetup}
          />
        </View>

        {cardStatus.rainSunset?.notice && cardStatus.rainSunset.hasRainCard && (
          <View className="px-4">
            <RainClosingCardNotice />
          </View>
        )}
        {cardStatus.wirexQuestionnaire && (
          <WirexQuestionnaireNotice status={cardStatus.wirexQuestionnaire} className="px-4" />
        )}
        {isWirex && <CardFuseMigration active={isFocused} className="px-[18px]" />}
        <HomeSpendCashbackTiles
          figures={tileFigures}
          spendLabel={isWirex ? undefined : 'Card balance'}
          variant="card"
        />
        {/* Where the rest is when the balance sits on two networks: one payment uses one. */}
        {isWirex && <CardSplitNote className="-mt-3 px-[18px]" />}
        {isWirex &&
          (borrowPosition.isError ? (
            <Pressable
              accessibilityRole="button"
              className="items-center px-[18px]"
              onPress={() => void Promise.all([borrowPosition.refetchGate(), refetchAll()])}
            >
              <Text className="text-brand">Credit details unavailable · Retry</Text>
            </Pressable>
          ) : borrowPosition.isLoading ? (
            <View className="px-[18px]">
              <Skeleton
                className="h-[123px] rounded-[23px]"
                accessibilityLabel="Loading credit details"
              />
            </View>
          ) : borrowPosition.figures ? (
            <View className="px-[18px]">
              <BorrowPositionCard
                {...borrowPosition.figures}
                onPress={() => router.push(path.CARD_CREDIT)}
              />
            </View>
          ) : null)}
        <HomeRecentActivity variant="card" />
      </View>
    </PageLayout>
  );
}
