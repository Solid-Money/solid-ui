import { useCallback, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';

import { BalanceHeadline } from '@/components/BalanceHeadline';
import AddToWalletModal from '@/components/Card/AddToWalletModal';
import CardDirectDepositModal from '@/components/Card/CardDirectDepositModal';
import CardFuseMigration from '@/components/Card/FuseMigration/CardFuseMigration';
import CardRevealSection from '@/components/Card/NewCardDetails/CardRevealSection';
import ManageCardSheet from '@/components/Card/NewCardDetails/ManageCardSheet';
import BorrowPositionCard from '@/components/Card/NewCardDetails/SpendMode/BorrowPositionCard';
import SpendModeModals from '@/components/Card/NewCardDetails/SpendMode/SpendModeModals';
import { useCardBorrowPositionFigures } from '@/components/Card/NewCardDetails/SpendMode/useCreditModeFigures';
import { useSpendModeFigures } from '@/components/Card/NewCardDetails/SpendMode/useSpendModeFigures';
import RainClosingCardNotice from '@/components/Card/RainSunset/RainClosingCardNotice';
import { RainClosingSheet } from '@/components/Card/RainSunset/RainClosingSheet';
import HomeBalancePills from '@/components/Home/NewHome/HomeBalancePills';
import HomeRecentActivity from '@/components/Home/NewHome/HomeRecentActivity';
import HomeSpendCashbackTiles from '@/components/Home/NewHome/HomeSpendCashbackTiles';
import PageLayout from '@/components/PageLayout';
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
import { CardProvider, CardStatus, type CardStatusResponse } from '@/lib/types';
import { formatBalance } from '@/lib/utils';
import {
  canAddFundsToCard,
  canDepositToCard,
  canWithdrawFromCard,
  isCustomerFundsRestricted,
} from '@/lib/utils/cardHelpers';
import { useCardPaneStore } from '@/store/useCardPaneStore';

export default function CardTabScreen({ cardStatus }: { cardStatus: CardStatusResponse }) {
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
  // The tile shows `availableToSpend`. A balance that failed to load leaves it unknown wherever
  // it counts cash: Cash and Smart, and Credit while Base is still on its own cash.
  const tileFigures = isWirex
    ? isSpendableError && figures.availableCountsCash
      ? { ...figures, availableToSpend: '—' }
      : figures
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
        <View className="gap-5">
          {isBalanceLoading ? (
            <View className="items-center gap-1 pt-2">
              <Text className="text-base font-medium text-white/70">Spendable</Text>
              <Skeleton className="h-[54px] w-52 rounded-xl" />
            </View>
          ) : displayBalance === undefined ? (
            <View className="items-center gap-1 pt-2">
              <Text className="text-base font-medium text-white/70">Spendable</Text>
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
            </View>
          ) : (
            <View>
              <BalanceHeadline
                balance={displayBalance}
                label="Spendable"
                mutedDecimals={false}
                symbol={symbol}
              />
              <HomeBalancePills
                canHaveCardCredit={false}
                dailyYield={dailyYield === undefined ? undefined : toDisplayAmount(dailyYield)}
                yieldSymbol={symbol}
              />
            </View>
          )}

          <View className="w-full flex-row justify-center gap-[13px] px-4">
            {canAddFunds && (
              <Pressable
                accessibilityRole="button"
                className="h-14 flex-1 items-center justify-center rounded-full bg-white px-2 active:opacity-80"
                onPress={addFunds}
              >
                <Text className="text-base font-semibold text-black">Add Funds</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityLabel={
                requests.length > 0 ? `Manage card, ${requests.length} approvals` : 'Manage card'
              }
              accessibilityRole="button"
              className="h-14 flex-1 flex-row items-center justify-center gap-2 rounded-full bg-card px-2 active:opacity-80"
              onPress={showManage}
            >
              <Image
                accessible={false}
                source={require('@/assets/images/card-tab/manage.svg')}
                style={{ width: 18, height: 18 }}
              />
              <Text className="text-base font-semibold text-white">Manage</Text>
              {requests.length > 0 && (
                <View className="rounded-full bg-brand px-1.5">
                  <Text className="text-xs font-semibold text-black">
                    {requests.length > 9 ? '9+' : requests.length}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        </View>

        <View className="px-[18px]">
          <CardRevealSection
            inline
            last4={cardDetails?.card_details?.last_4}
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
        {isWirex && <CardFuseMigration active={isFocused} className="px-[18px]" />}
        <HomeSpendCashbackTiles
          figures={tileFigures}
          spendLabel={isWirex ? undefined : 'Card balance'}
          variant="card"
        />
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
