import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  BackHandler,
  InteractionManager,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';

import AddToWalletModal from '@/components/Card/AddToWalletModal';
import CardLivePopup from '@/components/Card/CardLivePopup';
import CardWelcomePopup from '@/components/Card/CardWelcomePopup';
import FuseMigrationCard from '@/components/Card/FuseMigration/FuseMigrationCard';
import FuseMigrationPopup from '@/components/Card/FuseMigration/FuseMigrationPopup';
import FuseMigrationSheet from '@/components/Card/FuseMigration/FuseMigrationSheet';
import CardActionsRow from '@/components/Card/NewCardDetails/CardActionsRow';
import CardDetailsHeader from '@/components/Card/NewCardDetails/CardDetailsHeader';
import {
  getCardHeroDestination,
  HEADER_HEIGHT,
} from '@/components/Card/NewCardDetails/cardHeroLayout';
import CardLinksList from '@/components/Card/NewCardDetails/CardLinksList';
import CardRevealSection from '@/components/Card/NewCardDetails/CardRevealSection';
import EnableCardSpendingCard from '@/components/Card/NewCardDetails/EnableCardSpendingCard';
import EnableRealTimeFundingCard from '@/components/Card/NewCardDetails/EnableRealTimeFundingCard';
import { EASE_OUT_QUINT, HERO_ENTER, HeroEnter } from '@/components/Card/NewCardDetails/heroMotion';
import ManageCardSheet from '@/components/Card/NewCardDetails/ManageCardSheet';
import SpendingModeCard from '@/components/Card/NewCardDetails/SpendingModeCard';
import BorrowPositionCard from '@/components/Card/NewCardDetails/SpendMode/BorrowPositionCard';
import useCreditModeFigures from '@/components/Card/NewCardDetails/SpendMode/useCreditModeFigures';
import useSpendModeFigures from '@/components/Card/NewCardDetails/SpendMode/useSpendModeFigures';
import { useCardPaneVisibility } from '@/components/Card/NewCardDetails/useCardPaneVisibility';
import RainClosingCardNotice from '@/components/Card/RainSunset/RainClosingCardNotice';
import RealTimeFundingModal from '@/components/Card/RealTimeFundingModal';
import { usePageLeft } from '@/components/Navbar/Sidebar';
import { formatUsd, onChainToUsd } from '@/constants/cardSpendModule';
import { isCardSpendV2Configured } from '@/constants/cardSpendV2';
import { DEVICE_DIGITAL_WALLET, DigitalWalletType } from '@/constants/digital-wallet';
import { CARD_FROZEN_BY_SOLID_MESSAGE } from '@/constants/errors';
import { path } from '@/constants/path';
import { useBaseCreditInstance } from '@/hooks/useCardCreditPositions';
import { useCardDetails } from '@/hooks/useCardDetails';
import { useCardFreeze } from '@/hooks/useCardFreeze';
import { useCardProvider } from '@/hooks/useCardProvider';
import {
  CardSpendRegistrationSource,
  useCardSpendRegistration,
} from '@/hooks/useCardSpendRegistration';
import { useCardStatus } from '@/hooks/useCardStatus';
import { useCustomer } from '@/hooks/useCustomer';
import { useFuseMigration } from '@/hooks/useFuseMigration';
import { useOpenDepositFlow } from '@/hooks/useOpenDepositFlow';
import useRainRealTimeFunding from '@/hooks/useRainRealTimeFunding';
import { useRainSunset } from '@/hooks/useRainSunset';
import useUser from '@/hooks/useUser';
import { freezeCard, unfreezeCard } from '@/lib/api';
import { CardProvider, CardStatus, type RewardsTier } from '@/lib/types';
import {
  canAddFundsToCard,
  canToggleCardFreeze,
  canWithdrawFromCard,
  isCardFrozenBySolidError,
  isCustomerFundsRestricted,
} from '@/lib/utils/cardHelpers';
import { useCardHeroStore } from '@/store/useCardHeroStore';
import { useCardPaneStore } from '@/store/useCardPaneStore';
import { useCardWelcomePopupStore } from '@/store/useCardWelcomePopupStore';
import { useFuseMigrationStore } from '@/store/useFuseMigrationStore';

const HEADER_FADE_EXTENT = 32;
const HEADER_GRADIENT_FADE_MS = 280;
const AnimatedLinearGradient = Animated.createAnimatedComponent(LinearGradient);

/**
 * The card-details surface (Figma 20095:5393), rendered as a layer on the wallet
 * screen rather than a route of its own.
 *
 * It used to be `/card/details`. Pushing a screen meant mounting one — a scroll
 * view, four sections and their queries — on the JS thread at exactly the moment
 * the card was supposed to be gliding into place, and no amount of tuning the
 * animation fixed the stutter that caused. Here the tree is already mounted and
 * opening is a state change, so the transition has nothing to wait for.
 *
 * Deliberately has no background: the wallet content animates out underneath while
 * these sections animate in, both over the one app background, which is exactly
 * what the design's timeline describes.
 */
const CardDetailsPane = ({
  uiRefresh = false,
  tier,
}: {
  uiRefresh?: boolean;
  tier: RewardsTier;
}) => {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  // On desktop this pane is a column beside the sidebar, not the whole window.
  const pageLeft = usePageLeft();
  const isOpen = useCardPaneStore(state => state.isOpen);
  const originRect = useCardPaneStore(state => state.originRect);
  const closePane = useCardPaneStore(state => state.close);
  // Set by a `?wallet=apple|google` link (the home "Add to Apple Pay" banner),
  // which asks for the guide rather than merely for this pane.
  const walletGuide = useCardPaneStore(state => state.walletGuide);
  const dismissWalletGuide = useCardPaneStore(state => state.dismissWalletGuide);
  const startFlight = useCardHeroStore(state => state.start);
  const openSpendMode = useCardPaneStore(state => state.openSpendMode);

  // Shown here rather than on the old details route: card issuance sets this flag
  // and sends the user to /card/details, which on mobile now lands on this pane.
  const shouldShowWelcomePopup = useCardWelcomePopupStore(state => state.shouldShowWelcomePopup);
  const setShouldShowWelcomePopup = useCardWelcomePopupStore(
    state => state.setShouldShowWelcomePopup,
  );

  const { data: cardDetails, refetch, dataUpdatedAt } = useCardDetails();
  const refreshFreeze = useCardFreeze(cardDetails);
  const { data: cardStatus } = useCardStatus();
  // Rain sunset: the card-closing notice under the card art.
  const { sunset: rainSunset } = useRainSunset();
  // A card the sunset already closed gets the closed notice, and no actions: it
  // cannot be funded, frozen or spent from any more.
  const cardClosedBySunset = Boolean(rainSunset?.cardClosed);
  const showsClosingNotice =
    cardClosedBySunset || Boolean(rainSunset?.notice && rainSunset.hasRainCard);
  const { data: customer } = useCustomer();
  const { provider } = useCardProvider();
  // Either read: the status names the issuer from KYC on, so the card-live popup is never preceded
  // by a flash of Rain's while the card read catches up.
  const isWirexCard =
    provider === CardProvider.WIREX || cardStatus?.provider === CardProvider.WIREX;
  const openDepositFlow = useOpenDepositFlow();
  // Fuse-to-Base migration: a Wirex cardholder whose spendable balance is still on Fuse gets a
  // one-time popup, then a standing row on this pane; both open the same token list.
  const { user } = useUser();
  const fuseMigration = useFuseMigration();
  const fuseNoticeSeen = useFuseMigrationStore(state =>
    user?.userId ? Boolean(state.noticeSeenBy[user.userId]) : true,
  );
  const markFuseNoticeSeen = useFuseMigrationStore(state => state.markNoticeSeen);
  const [fuseSheetSource, setFuseSheetSource] = useState<'popup' | 'banner' | null>(null);
  const showsFuseMigration = isWirexCard && fuseMigration.isEligible;
  const [isFreezing, setIsFreezing] = useState(false);
  // When Solid last refused an unfreeze. Until a card read newer than that lands,
  // the details on screen are the ones that offered it, so a refresh that fails
  // must not bring the button back.
  const [solidFreezeRefusedAt, setSolidFreezeRefusedAt] = useState<number | null>(null);
  const [isAddToWalletOpen, setIsAddToWalletOpen] = useState(false);
  const [walletFromManage, setWalletFromManage] = useState<DigitalWalletType | undefined>();
  // The card-spending sheet is owned here rather than by the action row, because two
  // things open it: the row's own "Set up"/"Spending" button, and a "Show details" tap
  // on a card that cannot spend yet. One instance above both also keeps it reachable
  // when the row hides its button (a frozen card) — which is exactly when a blocked
  // reveal still needs somewhere to send the user. `null` is closed; the value it holds
  // is which entry point opened it, for the registration funnel.
  const [spendSheetSource, setSpendSheetSource] = useState<CardSpendRegistrationSource | null>(
    null,
  );
  // Which funds the card draws on — cash, credit or both. UI only for now: the
  // sheet previews the three modes and never commits one.
  const spendModeFigures = useSpendModeFigures();
  // The borrow-position card counts Base as well as Fuse, so a loan drawn only on Base still
  // shows here. Base is read only for a cardholder live on it; everyone else reads Fuse alone,
  // through the registration the figures above already use.
  const { isLive: borrowsOnBase } = useBaseCreditInstance();
  const creditFigures = useCreditModeFigures({ enabled: borrowsOnBase });
  const showsBorrowPosition =
    spendModeFigures.showsBorrowPosition ||
    creditFigures.hasDebt ||
    (spendModeFigures.canBorrow && creditFigures.hasLine);
  /**
   * Real-Time Funding: the card draws from the cardholder's own wallet at the
   * moment of the swipe, on an ERC-20 allowance they grant in advance.
   *
   * Its own hook instance here rather than inside the modal, because the row
   * above the modal has to know whether to render at all — and the row is the
   * only entry point, so the modal having its own copy of the status would be
   * a second query answering a question this one already asked.
   */
  const realTimeFunding = useRainRealTimeFunding();
  const [isRtfModalOpen, setIsRtfModalOpen] = useState(false);
  // Clearing the error on open rather than on close: an error left over from a
  // failed attempt belongs on the row until the cardholder does something
  // about it, and reopening the modal is them doing exactly that.
  const clearRtfError = realTimeFunding.clearError;
  const openRtfModal = useCallback(() => {
    clearRtfError();
    setIsRtfModalOpen(true);
  }, [clearRtfError]);
  // Its own instance, so a failed enable reports here rather than in the Manage sheet.
  const spendRegistration = useCardSpendRegistration();
  /**
   * Card spending was set up and both modules are now off, so the card declines everything.
   *
   * Only when the read can say WHICH module the Safe belongs to. A build that is configured
   * for v2 but could not read it (`v2Available` false) cannot tell a migrated Safe from a v1
   * one — the registration falls back to reporting v1 — and re-enabling v1 on a migrated Safe
   * would leave v2 inert while it still holds the collateral. A build with v2 switched off has
   * only ever put Safes on v1, so it has nothing to be unsure about.
   */
  const showsEnableSpending =
    // A card with nothing working is waiting on v2, which only a v2 read can report,
    // so it needs no guard of its own.
    spendRegistration.isAwaitingV2 ||
    (spendRegistration.isRevoked &&
      (spendRegistration.registration?.v2Available === true || !isCardSpendV2Configured()));
  const enableCardSpending = useCallback(async () => {
    const carried = spendRegistration.carriedLimit;
    const limit = carried ?? spendRegistration.limit;
    if (!limit) return;
    try {
      // Registered already, so `register` sends only `enableModule` for the module the Safe
      // is registered on, and the daily figure is ignored — it is passed for the funnel.
      // A Safe awaiting v2 is not registered there, so both carried caps are sent and
      // written. False means the signature prompt was dismissed: nothing changed, so say
      // nothing.
      if (
        !(await spendRegistration.register(
          onChainToUsd(limit.dailyLimitUsd),
          'spending_banner',
          carried ? onChainToUsd(carried.monthlyLimitUsd) : undefined,
        ))
      ) {
        return;
      }
      Toast.show({
        type: 'success',
        text1: 'Card spending is on',
        text2: `Your card can spend up to ${formatUsd(limit.dailyLimitUsd)} a day again.`,
        props: { badgeText: '' },
      });
    } catch {
      // The hook recorded the reason as `error`, which the row shows in place of its subtitle.
    }
  }, [spendRegistration]);
  // Stable identities: the reveal section folds its opener into the memoised toggle
  // handler, which would be rebuilt on every render of this pane otherwise.
  const openSpendSheet = useCallback(() => setSpendSheetSource('spending_sheet'), []);
  const openSpendSheetFromReveal = useCallback(() => setSpendSheetSource('card_reveal'), []);
  const isVisible = useCardPaneVisibility(isOpen);
  // Laid out (invisibly) once the wallet screen has settled, so the first open costs
  // no more than the ones after it.
  const [isWarm, setIsWarm] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const headerGradientOpacity = useSharedValue(0);
  const headerGradientAnimatedStyle = useAnimatedStyle(() => ({
    opacity: headerGradientOpacity.value,
  }));

  useEffect(() => {
    headerGradientOpacity.value = withTiming(isOpen ? 1 : 0, {
      duration: HEADER_GRADIENT_FADE_MS,
      easing: EASE_OUT_QUINT,
    });
  }, [headerGradientOpacity, isOpen]);

  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => setIsWarm(true));
    return () => task.cancel();
  }, []);

  useEffect(() => {
    if (isOpen) {
      // Always open at the top: the card's landing position is computed rather than
      // measured, so a scroll position left over from a previous visit would put the
      // real card somewhere the clone isn't flying to.
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    // A dismissed pane must not leave its spending sheet floating over the wallet: the
    // dialog is portalled, so it outlives the layer that opened it. Clearing the source
    // rather than merely hiding it also stops the sheet reappearing on the next visit.
    setSpendSheetSource(null);
    setIsAddToWalletOpen(false);
    // Same for the Fuse-to-Base sheet: closing the pane (Android Back included) must not leave
    // it set to reopen by itself on the next visit.
    setFuseSheetSource(null);
  }, [isOpen]);

  const isCardFrozen = cardDetails?.status === CardStatus.FROZEN;
  const canToggleFreeze =
    canToggleCardFreeze(cardDetails) &&
    (solidFreezeRefusedAt === null || dataUpdatedAt > solidFreezeRefusedAt);
  // Add funds and Withdraw part ways on a frozen card — see the two helpers.
  const fundsAccess = {
    isCardFrozen,
    isCustomerRestricted: isCustomerFundsRestricted(customer?.status),
    provider,
  };

  /**
   * Dismiss: fly the card back to where it came from, then let the pane's sections
   * animate out and the wallet's animate back in. `originRect` is null when the pane
   * was opened by a deep link rather than a tap, in which case there's nowhere to
   * fly back to and it simply closes.
   */
  const close = useCallback(() => {
    if (originRect) {
      startFlight(
        getCardHeroDestination({
          windowWidth,
          topInset: insets.top,
          pageLeft,
          centerX: originRect.x + originRect.width / 2,
        }),
        originRect,
        cardDetails?.card_details?.last_4 ?? '',
        tier,
      );
    }
    closePane();
  }, [originRect, startFlight, windowWidth, pageLeft, insets.top, cardDetails, tier, closePane]);

  // Android's hardware back closes the pane, matching what the header's back button
  // does — without this it would leave the wallet screen entirely.
  useEffect(() => {
    if (Platform.OS !== 'android' || !isOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => subscription.remove();
  }, [isOpen, close]);

  const handleFreezeToggle = useCallback(async () => {
    try {
      setIsFreezing(true);
      await (isCardFrozen ? unfreezeCard() : freezeCard());
      await refetch();
    } catch (error) {
      if (isCardFrozen && (await isCardFrozenBySolidError(error))) {
        // Retrying can't help: hide the button now, and let the refreshed
        // details say what the card's state really is.
        setSolidFreezeRefusedAt(Date.now());
        Alert.alert('Card frozen by Solid', CARD_FROZEN_BY_SOLID_MESSAGE);
        void refetch();
      } else {
        Alert.alert(
          'Error',
          `Failed to ${isCardFrozen ? 'unfreeze' : 'freeze'} card. Please try again.`,
        );
      }
    } finally {
      setIsFreezing(false);
    }
  }, [isCardFrozen, refetch]);

  // The wallet's ScrollView loses the browser scrollbar's width on desktop web,
  // while this absolute pane does not. Keep the pane on the measured card centre so
  // opening it never adds the resulting half-scrollbar horizontal drift.
  const pageCenterX = pageLeft + (windowWidth - pageLeft) / 2;
  const originCenterX = originRect ? originRect.x + originRect.width / 2 : pageCenterX;
  const columnAlignmentStyle = {
    transform: [{ translateX: originCenterX - pageCenterX }],
  };

  return (
    // Three states: cold (out of layout, so it costs the wallet screen nothing at
    // startup), warm (laid out but transparent and untouchable, ready to open
    // instantly), and visible.
    <View
      pointerEvents={isOpen ? 'auto' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        styles.layer,
        !isVisible && !isWarm && styles.cold,
        !isVisible && styles.warm,
      ]}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingTop: insets.top + HEADER_HEIGHT }}
        showsVerticalScrollIndicator={false}
      >
        <View className="mx-auto w-full max-w-[40rem] px-4" style={columnAlignmentStyle}>
          <CardRevealSection
            uiRefresh={uiRefresh}
            last4={cardDetails?.card_details?.last_4}
            tier={tier}
            cardholderName={cardDetails?.cardholder_name}
            provider={provider}
            onRequireSpendSetup={openSpendSheetFromReveal}
            // The card's own issuing country, falling back to the KYC residence
            // country the status endpoint reports (it's absent for test overrides).
            issuingCountryCode={cardDetails?.issuing_country ?? cardStatus?.country}
          />
          {/* Rain sunset: right under the card art (Figma "2 · Card screen · closing
              notice"), above the action row. */}
          {showsClosingNotice ? (
            <HeroEnter spec={HERO_ENTER.closingNotice} style={styles.closingNotice}>
              <RainClosingCardNotice />
            </HeroEnter>
          ) : null}
          {cardClosedBySunset ? null : (
            <HeroEnter spec={HERO_ENTER.actions} style={styles.actionsRow}>
              <CardActionsRow
                isCardFrozen={isCardFrozen}
                canToggleFreeze={uiRefresh ? refreshFreeze.canToggleFreeze : canToggleFreeze}
                isFreezing={uiRefresh ? refreshFreeze.isFreezing : isFreezing}
                onFreezeToggle={uiRefresh ? refreshFreeze.onFreezeToggle : handleFreezeToggle}
                onManagePress={openSpendSheet}
                canAddFunds={canAddFundsToCard(fundsAccess)}
              />
            </HeroEnter>
          )}
          {/* In the spend-mode row's place, which cannot show at the same time: that row needs
              card spending to be on, and this one is only here while it is off. */}
          {showsEnableSpending ? (
            <HeroEnter spec={HERO_ENTER.spendMode} style={styles.spendModeCard}>
              <EnableCardSpendingCard
                isEnabling={spendRegistration.isRegistering}
                isPaused={spendRegistration.isPaused}
                error={spendRegistration.error}
                onEnable={enableCardSpending}
              />
            </HeroEnter>
          ) : null}
          {/* Hidden outright rather than shown inert while the card has only one way to be
              funded. Until this build can reach the v2 module there is nothing to change to,
              and a "Spend mode: Cash [Change]" row that cannot change anything is worse than
              no row — it is the one surface that would give away a migration the cardholder
              is deliberately never asked about. */}
          {spendModeFigures.canChangeMode ? (
            <HeroEnter spec={HERO_ENTER.spendMode} style={styles.spendModeCard}>
              <SpendingModeCard mode={spendModeFigures.mode} onChangeMode={openSpendMode} />
            </HeroEnter>
          ) : null}
          {showsFuseMigration ? (
            <HeroEnter spec={HERO_ENTER.spendMode} style={styles.fuseMigrationCard}>
              <FuseMigrationCard
                movableUsd={fuseMigration.movableUsd}
                onPress={() => {
                  fuseMigration.clearError();
                  setFuseSheetSource('banner');
                }}
              />
            </HeroEnter>
          ) : null}
          {/* Until the allowance is granted, Rain declines every authorization on
              this card — so this starts as a blocking task, not an option, and
              it sits with the other "how this card spends" rows rather than
              lower down with the promotional surfaces.

              Once the approvals land the row stays, as a receipt. It used to
              disappear, which left the cardholder who had just granted an
              unlimited allowance with no confirmation it worked and no way to
              check later: the only evidence is an allowance on a chain they
              cannot read. `sectionState` carries the distinction — `pending`
              is the task, `approved` is the receipt. */}
          {realTimeFunding.sectionState === 'pending' && realTimeFunding.chain ? (
            <HeroEnter spec={HERO_ENTER.borrowPosition} style={styles.realTimeFundingCard}>
              <EnableRealTimeFundingCard
                assetSymbols={realTimeFunding.work.assetSymbols}
                chainName={realTimeFunding.chain.name}
                networkCount={realTimeFunding.work.signatures}
                isApproving={realTimeFunding.isApproving}
                error={realTimeFunding.error}
                onApprove={openRtfModal}
              />
            </HeroEnter>
          ) : null}
          {realTimeFunding.sectionState === 'approved' &&
          realTimeFunding.approved.chainNames.length > 0 ? (
            <HeroEnter spec={HERO_ENTER.borrowPosition} style={styles.realTimeFundingCard}>
              <EnableRealTimeFundingCard
                isApproved
                assetSymbols={realTimeFunding.approved.assetSymbols}
                chainName={realTimeFunding.approved.chainNames[0]}
                networkCount={realTimeFunding.approved.chainNames.length}
              />
            </HeroEnter>
          ) : null}
          {/* Shown to anyone who has a credit line, not only to someone already in debt —
              see `showsBorrowPosition`. A cardholder on Credit needs to see what they can
              spend against BEFORE they spend it; gating on the loan meant the first thing
              they learned about their own line was a decline. */}
          {showsBorrowPosition ? (
            <HeroEnter spec={HERO_ENTER.borrowPosition} style={styles.borrowPositionCard}>
              <BorrowPositionCard
                borrowed={creditFigures.borrowed}
                creditLimit={creditFigures.creditLimit}
                borrowApy={creditFigures.borrowApy}
                borrowedProgress={creditFigures.borrowedProgress}
                onPress={() => router.push(path.CARD_CREDIT)}
              />
            </HeroEnter>
          ) : null}
          <HeroEnter spec={HERO_ENTER.links} style={styles.linksList}>
            <CardLinksList />
          </HeroEnter>
          <View className="h-32" />
        </View>
      </ScrollView>
      <AnimatedLinearGradient
        colors={['#111111', 'rgba(17,17,17,0.78)', 'rgba(17,17,17,0)']}
        locations={[0, 0.55, 1]}
        pointerEvents="none"
        style={[
          styles.headerGradient,
          { height: insets.top + HEADER_HEIGHT + HEADER_FADE_EXTENT },
          headerGradientAnimatedStyle,
        ]}
      />
      {/* A true transparent overlay: the scroll content passes behind this header
          instead of stopping below a separate black layout row. */}
      <View
        // On web, box-none re-enables children even beneath the closed pane's
        // pointerEvents="none". Keep its invisible back button out of hit testing.
        pointerEvents={isOpen ? 'box-none' : 'none'}
        style={[styles.headerOverlay, { paddingTop: insets.top }]}
      >
        <View className="mx-auto w-full max-w-[40rem]" style={columnAlignmentStyle}>
          <CardDetailsHeader onBack={close} />
        </View>
      </View>
      {/* Wait until the issuer query has answered (provider resolves non-null)
          before choosing a popup, so a Wirex card never flashes the non-Wirex
          welcome popup first. */}
      {provider !== null &&
        (isWirexCard ? (
          <CardLivePopup
            isOpen={isOpen && shouldShowWelcomePopup}
            onClose={() => setShouldShowWelcomePopup(false)}
            last4={cardDetails?.card_details?.last_4}
            onAddFunds={
              canAddFundsToCard(fundsAccess)
                ? () => openDepositFlow({ source: 'card_live_popup', buttonText: 'Add funds' })
                : undefined
            }
            wallet={DEVICE_DIGITAL_WALLET}
            onAddToWallet={wallet => {
              setWalletFromManage(wallet);
              setIsAddToWalletOpen(true);
            }}
          />
        ) : (
          <CardWelcomePopup
            isOpen={isOpen && shouldShowWelcomePopup}
            onClose={() => setShouldShowWelcomePopup(false)}
          />
        ))}
      {/* After the card-live popup, never on top of it: that one belongs to a brand-new card. */}
      <FuseMigrationPopup
        isOpen={
          isOpen &&
          showsFuseMigration &&
          !fuseNoticeSeen &&
          !shouldShowWelcomePopup &&
          fuseSheetSource === null
        }
        movableUsd={fuseMigration.movableUsd}
        onClose={() => {
          if (user?.userId) markFuseNoticeSeen(user.userId);
        }}
        onReview={() => {
          fuseMigration.clearError();
          setFuseSheetSource('popup');
        }}
      />
      <FuseMigrationSheet
        isOpen={isOpen && fuseSheetSource !== null}
        source={fuseSheetSource ?? 'banner'}
        onClose={() => setFuseSheetSource(null)}
        items={fuseMigration.items}
        movableUsd={fuseMigration.movableUsd}
        needsBaseEnable={fuseMigration.needsBaseEnable}
        isMigrating={fuseMigration.isMigrating}
        isEnablingBase={fuseMigration.isEnablingBase}
        error={fuseMigration.error}
        onMigrate={fuseMigration.migrate}
      />
      <ManageCardSheet
        isOpen={isOpen && spendSheetSource !== null}
        onOpenChange={open => setSpendSheetSource(open ? 'spending_sheet' : null)}
        source={spendSheetSource ?? 'spending_sheet'}
        onAddToWallet={wallet => {
          setWalletFromManage(wallet);
          setIsAddToWalletOpen(true);
        }}
        canWithdraw={canWithdrawFromCard(fundsAccess)}
        freeze={uiRefresh ? refreshFreeze : undefined}
      />
      {/* Gated on `isOpen` like every other modal here: this pane stays mounted
          behind the wallet screen, and a modal that ignored that would reopen
          itself over the wallet the moment the pane closed mid-approval. */}
      <RealTimeFundingModal
        isOpen={isOpen && isRtfModalOpen}
        status={realTimeFunding.status}
        chain={realTimeFunding.chain}
        work={realTimeFunding.work}
        progress={realTimeFunding.progress}
        isApproving={realTimeFunding.isApproving}
        error={realTimeFunding.error}
        onClose={() => setIsRtfModalOpen(false)}
        onApprove={realTimeFunding.approve}
      />
      <AddToWalletModal
        trigger={null}
        isOpen={isAddToWalletOpen || (isOpen && walletGuide !== null)}
        onOpenChange={open => {
          setIsAddToWalletOpen(open);
          // Closing has to clear the link's request as well, or the guide would
          // immediately re-open from it.
          if (!open) dismissWalletGuide();
        }}
        initialWallet={walletGuide ?? walletFromManage}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  // Above PageLayout's mobile navbar overlay (zIndex 50), which would otherwise
  // paint over this pane's header and eat the taps meant for its back button.
  layer: { zIndex: 60 },
  cold: { display: 'none' },
  warm: { opacity: 0 },
  headerGradient: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 9,
  },
  headerOverlay: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 10,
  },
  // Figma vertical rhythm (26134:23654): 51 from the panel to the action icons, 53
  // to the spend-mode row, then 20 between each card down the stack.
  closingNotice: { marginTop: 24 },
  actionsRow: { marginTop: 51 },
  spendModeCard: { marginTop: 53 },
  realTimeFundingCard: { marginTop: 20 },
  fuseMigrationCard: { marginTop: 20 },
  borrowPositionCard: { marginTop: 20 },
  linksList: { marginTop: 20 },
});

export default CardDetailsPane;
