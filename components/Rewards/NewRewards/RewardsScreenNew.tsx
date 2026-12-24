import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';

import HeaderHelpButton from '@/components/Navbar/HeaderHelpButton';
import PageLayout from '@/components/PageLayout';
import BlackFridayPromotion from '@/components/Promotions/BlackFridayPromotion';
import ReferralProgramModalNew from '@/components/Referral/ReferralProgramModalNew';
import RewardsWelcomePopup from '@/components/Rewards/RewardsWelcomePopup';
import {
  TAB_SUMMARY_ACTION_ROW,
  TabSummary,
  TabSummaryActionButton,
  TabSummaryActionSkeleton,
  TabSummaryHeadline,
} from '@/components/TabSummary';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { SPIN_WIN_MODAL } from '@/constants/modals';
import { path } from '@/constants/path';
import { MOCK_REWARDS_USER_DATA } from '@/constants/rewards';
import { SPIN_WIN } from '@/constants/spinWinDesign';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { cardDetailsQueryOptions } from '@/hooks/cardDetailsQueryOptions';
import { useAiApiOverview } from '@/hooks/useAiApi';
import { useBlackFridayPromotion } from '@/hooks/useBlackFridayCampaign';
import { useCashbackAssetRewards } from '@/hooks/useCashbackAsset';
import { useCashbackDetails } from '@/hooks/useCashbackDetails';
import { useUiRefresh } from '@/hooks/useFeatureAccess';
import { usePoints } from '@/hooks/usePoints';
import {
  useOptInToRewards,
  usePointsProgram,
  useReferralSummary,
  useReferralV4Summary,
  useRewardsUserData,
} from '@/hooks/useRewards';
import { useSpinStatus } from '@/hooks/useSpinWin';
import { useTierMembership } from '@/hooks/useTierMembership';
import { track } from '@/lib/analytics';
import { cashbackRewardsTotalUsd } from '@/lib/cashbackAsset';
import { isDevFeatureEnabled } from '@/lib/config';
import { isLocalRewardsPreview } from '@/lib/localRewardsPreview';
import { isReferralV4Live } from '@/lib/referral/referralV4';
import { resolveUserCashbackRate } from '@/lib/tierCashback';
import { isTierOnTrial, nextPurchasableTier } from '@/lib/tierUpgrade';
import { RewardsTier } from '@/lib/types';
import { useRewardsIntroStore } from '@/store/useRewardsIntroStore';
import { useRewardsWelcomePopupStore } from '@/store/useRewardsWelcomePopupStore';
import { useSpinWinModalStore } from '@/store/useSpinWinModalStore';
import { useTierUpgradeStore } from '@/store/useTierUpgradeStore';
import { useUserStore } from '@/store/useUserStore';

import JoinTierClubCard from './JoinTierClubCard';
import PointsHeadline from './PointsHeadline';
import PointsSeasonCards from './PointsSeasonCards';
import RewardsHelpModal from './RewardsHelpModal';
import RewardsSummaryCard from './RewardsSummaryCard';
import { resolveTierUpgradeCardData } from './skipTheLine';
import { resolveTierBenefitRates } from './tierBenefitCards';
import TierBenefitsGrid from './TierBenefitsGrid';
import TierHeadline from './TierHeadline';
import TierMembershipSheet from './TierMembershipSheet';
import TierPointsSheet from './TierPointsSheet';
import TierTrialPill from './TierTrialPill';
import TierUpgradeCard from './TierUpgradeCard';

const localRewardsData = {
  ...MOCK_REWARDS_USER_DATA,
  nextTier: null,
  totalPoints: 4820,
  cashbackRate: 3,
};

export default function RewardsScreenNew() {
  const isFocused = useIsFocused();
  const uiRefresh = useUiRefresh();
  const selectedUserId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const {
    data: userRewards,
    isLoading,
    isError: isRewardsError,
  } = useRewardsUserData({ enabled: !isLocalRewardsPreview });
  const rewardsData = isLocalRewardsPreview ? localRewardsData : userRewards;
  const { data: referralSummary } = useReferralSummary();
  // Referral v4's switch: while it is off — or its summary can't be read — the
  // referral entry points keep opening today's popup.
  const { data: referralV4, isLoading: isReferralV4Loading } = useReferralV4Summary({
    enabled: !isLocalRewardsPreview,
  });
  const isReferralV4 = isReferralV4Live(referralV4);
  const { data: cardDetails } = useQuery(
    cardDetailsQueryOptions(isLocalRewardsPreview ? undefined : selectedUserId),
  );
  const cashbackDetails = useCashbackDetails(rewardsData, cardDetails ?? undefined, {
    rewardsFailed: isRewardsError,
  });
  const { data: spinStatus } = useSpinStatus();
  const { data: membership } = useTierMembership({ enabled: !isLocalRewardsPreview });
  const { promotion: blackFridayPromotion } = useBlackFridayPromotion();
  const { data: aiApi } = useAiApiOverview({ enabled: !isLocalRewardsPreview });
  // Loaded ahead so the "How to earn" sheet opens with its rates ready.
  usePointsProgram({ enabled: !isLocalRewardsPreview });
  const { points } = usePoints();
  const openSpinWinModal = useSpinWinModalStore(state => state.setModal);
  const { mutate: joinRewards, isPending: isJoining } = useOptInToRewards();
  const hasCompletedIntro = useRewardsIntroStore(
    state => !selectedUserId || Boolean(state.completedByUserId[selectedUserId]),
  );
  const completeIntro = useRewardsIntroStore(state => state.complete);
  const welcomeDismissed = useRewardsWelcomePopupStore(state => state.dismissed);
  const setWelcomeDismissed = useRewardsWelcomePopupStore(state => state.setDismissed);

  const { referral: referralParam } = useLocalSearchParams<{ referral?: string }>();
  const [isReferralModalOpen, setIsReferralModalOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const openTierUpgrade = useTierUpgradeStore(state => state.open);
  const [isMembershipSheetOpen, setIsMembershipSheetOpen] = useState(false);
  const [isPointsSheetOpen, setIsPointsSheetOpen] = useState(false);

  /**
   * Opens the upgrade flow on a specific tier.
   *
   * A modal rather than a route: this screen is where the user came to read
   * their rewards, and pricing an upgrade they may not buy is not worth taking
   * the page away and handing them a back stack to unwind.
   */
  const handleUpgradeTier = useCallback(
    (tier: RewardsTier | null) => {
      // Prime and Ultra are the tiers that are for sale. Anything else — Core,
      // or no tier at all — means "whichever one is next", which the flow
      // resolves from the membership it already holds. Passing it on rather
      // than resolving it here also means a press that turns out to have
      // nothing to sell says so, instead of doing nothing at all.
      openTierUpgrade(tier === RewardsTier.PRIME || tier === RewardsTier.ULTRA ? tier : null);
    },
    [openTierUpgrade],
  );

  // The rewards program requires an explicit opt-in; `hasOptedIn` defaults to
  // true when the backend doesn't send it, so we never prompt prematurely.
  const hasOptedIn = rewardsData?.hasOptedIn ?? true;
  const rewardsLocked = Boolean(rewardsData && !hasOptedIn);
  const { rewards: cashbackRewards } = useCashbackAssetRewards({ enabled: !rewardsLocked });
  const legacyPoints = rewardsData?.legacyPoints ?? 0;
  const showRewardsIntro = isFocused && rewardsLocked && !hasCompletedIntro;
  const showWelcomePopup = isFocused && rewardsLocked && hasCompletedIntro && !welcomeDismissed;

  useEffect(() => {
    if (isFocused && rewardsLocked && hasCompletedIntro && welcomeDismissed) {
      router.replace(path.HOME);
    }
  }, [hasCompletedIntro, isFocused, rewardsLocked, welcomeDismissed]);

  /**
   * The referral program, wherever it is opened from: the v4 Refer screen while
   * v4 is live, today's popup otherwise.
   */
  const openReferral = useCallback(() => {
    if (isReferralV4) {
      router.push(path.REFER);
      return;
    }
    track(TRACKING_EVENTS.REFERRAL_SCREEN_VIEWED, {
      program: 'legacy',
      hasInvites: (referralSummary?.referrals.length ?? 0) > 0,
    });
    setIsReferralModalOpen(true);
  }, [isReferralV4, referralSummary?.referrals.length]);

  // Support the `/rewards?referral=open` deep link (e.g. settings "Refer & Earn",
  // `/referral`, referral pushes). Waits for the v4 switch so the link lands on
  // the right referral screen rather than flashing the popup first.
  useEffect(() => {
    if (referralParam !== 'open' || isReferralV4Loading) return;
    router.setParams({ referral: undefined });
    openReferral();
  }, [referralParam, isReferralV4Loading, openReferral]);

  if (isLoading && !isLocalRewardsPreview) {
    return (
      <PageLayout
        scrollable={false}
        mobileTitle={null}
        mobileHeaderRightAction="help"
        onMobileHeaderHelpPress={() => setIsHelpOpen(true)}
        desktopHeaderRightAction={
          <HeaderHelpButton
            accessibilityLabel="How rewards work"
            onPress={() => setIsHelpOpen(true)}
          />
        }
        additionalContent={
          <RewardsHelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
        }
      >
        <TabSummary
          headline={
            <TabSummaryHeadline
              label={<Skeleton className="h-6 w-24 rounded-md" />}
              value={<Skeleton className="h-[54px] w-40 rounded-xl" />}
            />
          }
          actions={<TabSummaryActionSkeleton count={2} />}
        />
      </PageLayout>
    );
  }

  // Rewards data failed to load (or the user has none yet) — render the full
  // page with Core-tier defaults and zeroed stats rather than an error state.
  const currentTier = rewardsData?.currentTier ?? RewardsTier.CORE;
  const totalPoints = rewardsData?.totalPoints ?? 0;
  const pointsProgress =
    membership?.pointsUnlockEnabled &&
    rewardsData?.nextTier &&
    Number.isFinite(rewardsData.nextTierPoints) &&
    rewardsData.nextTierPoints > 0
      ? { nextTier: rewardsData.nextTier, targetPoints: rewardsData.nextTierPoints }
      : undefined;
  const { nextTier, targetPoints, skipLine, showTierUpgradeCard } = resolveTierUpgradeCardData({
    currentTier,
    nextTier: rewardsData?.nextTier,
    targetPoints: rewardsData?.nextTierPoints,
    skipLine: rewardsData?.fuseSkipLine,
    allowFallback: isDevFeatureEnabled,
  });

  /**
   * The membership teaser, and the tier it points at.
   *
   * Shown only once the backend says points no longer unlock tiers AND there is
   * something to sell — a tier on offer that the user does not already hold.
   * Both halves matter: without the first this would duplicate v2's card, and
   * without the second it would invite an Ultra member to join a club they are
   * already in.
   */
  const joinClubTier = nextPurchasableTier(membership);
  const showJoinClubCard = Boolean(membership && !membership.pointsUnlockEnabled);

  if (rewardsLocked) {
    return (
      <PageLayout isLoading={welcomeDismissed}>
        <RewardsHelpModal
          isOpen={showRewardsIntro}
          onClose={() => router.replace(path.HOME)}
          onComplete={() => {
            if (selectedUserId) {
              setWelcomeDismissed(false);
              completeIntro(selectedUserId);
            }
          }}
        />
        <RewardsWelcomePopup
          isOpen={showWelcomePopup}
          variant={legacyPoints > 0 ? 'existing' : 'new'}
          oldPoints={legacyPoints}
          legacyCarryoverPoints={rewardsData?.legacyCarryoverPoints ?? 0}
          startingTier={rewardsData?.startingTier ?? currentTier}
          isJoining={isJoining}
          onAgree={() => joinRewards()}
          onClose={() => {
            setWelcomeDismissed(true);
            router.replace(path.HOME);
          }}
        />
      </PageLayout>
    );
  }

  // v4's total already includes the legacy rewards paid, so it replaces today's figure.
  const referrals = isReferralV4
    ? (referralV4?.totals.earnedUsd ?? 0)
    : (referralSummary?.totalRewardedUsd ?? 0);
  // Both the benefit card's "N% Cashback" title and the cashback sheet's "Your
  // cashback rate" row read this, so they can't disagree with each other.
  const cashbackRate = resolveUserCashbackRate(rewardsData, currentTier);

  // Core grants neither the yield boost nor subscription cashback, so on a
  // Core test account both cards correctly disappear — which leaves nothing to
  // review. Off production, preview them at stock Prime rates instead.
  const benefitRates = resolveTierBenefitRates(
    {
      yieldBoostPercentage: rewardsData?.yieldBoostPercentage ?? 0,
      yieldBoostCap: rewardsData?.yieldBoostCap ?? 0,
      yieldBoostEarned: rewardsData?.yieldBoostEarned ?? 0,
      subscriptionDiscountRate: rewardsData?.subscriptionDiscountRate ?? 0,
    },
    isDevFeatureEnabled,
  );

  const openBreakdown = () => {
    if (!cashbackRewards) return;
    if (!isLocalRewardsPreview) {
      track(TRACKING_EVENTS.CASHBACK_ASSET_ENTRY_PRESSED, {
        entry: 'rewards_card',
        current: cashbackRewards.current.asset,
        ready_usd: cashbackRewards.readyUsd,
        pending_usd: cashbackRewards.pendingUsd,
      });
    }
    router.push(path.CASHBACK_REWARDS);
  };

  return (
    <PageLayout
      mobileTitle={null}
      mobileHeaderRightAction="help"
      onMobileHeaderHelpPress={() => setIsHelpOpen(true)}
      desktopHeaderRightAction={
        <HeaderHelpButton
          accessibilityLabel="How rewards work"
          onPress={() => setIsHelpOpen(true)}
        />
      }
      additionalContent={
        <RewardsHelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      }
    >
      <View className="mb-5 w-full pb-24">
        <View className="mb-5 gap-5">
          {isLocalRewardsPreview && (
            <Text className="text-center text-sm text-white/60">Preview data</Text>
          )}
          <TabSummary
            className={cashbackRewards ? 'gap-5' : undefined}
            headline={
              cashbackRewards || uiRefresh ? (
                <TierHeadline
                  tier={currentTier}
                  points={totalPoints}
                  trial={rewardsData?.activeTierTrial}
                  onPressTier={() => setIsMembershipSheetOpen(true)}
                  onPressPoints={() => setIsPointsSheetOpen(true)}
                  claim={
                    cashbackRewards && {
                      totalUsd: cashbackRewardsTotalUsd(cashbackRewards),
                      onPress: openBreakdown,
                    }
                  }
                />
              ) : (
                <PointsHeadline
                  tier={currentTier}
                  points={totalPoints}
                  badge={<TierTrialPill trial={rewardsData?.activeTierTrial} />}
                  onPressTier={() => setIsMembershipSheetOpen(true)}
                  onPressPoints={() => setIsPointsSheetOpen(true)}
                />
              )
            }
            actions={
              <View className={TAB_SUMMARY_ACTION_ROW}>
                <TabSummaryActionButton
                  label={cashbackRewards ? 'Claim rewards' : 'Invite friends'}
                  labelClassName={cashbackRewards ? 'text-base' : undefined}
                  primary
                  className="flex-1"
                  onPress={cashbackRewards ? openBreakdown : openReferral}
                />
                <TabSummaryActionButton
                  label="Explore tiers"
                  labelClassName={cashbackRewards ? 'text-base' : undefined}
                  className="flex-1"
                  onPress={() => router.push(path.REWARDS_BENEFITS)}
                />
              </View>
            }
          />

          {blackFridayPromotion && (
            <View className="px-4">
              <BlackFridayPromotion promotion={blackFridayPromotion} />
            </View>
          )}

          {/* The spin & win flow is a native-only modal — SpinWinModalProvider
              force-closes itself on web — so the button stays native-only. It is
              deliberately NOT gated on `spinStatus.isAllowed`: the provider
              already closes itself when the backend says the user isn't
              eligible, and gating here made the button vanish silently whenever
              the status request hadn't resolved or failed. */}
          {Platform.OS !== 'web' && spinStatus?.isAllowed && (
            <View className="px-4">
              <Pressable
                onPress={() => openSpinWinModal(SPIN_WIN_MODAL.OPEN_HOME)}
                style={{ backgroundColor: SPIN_WIN.colors.goldSubtle }}
                className="h-14 items-center justify-center rounded-full transition-all active:scale-95 active:opacity-80"
              >
                <Text className="text-base font-bold" style={{ color: SPIN_WIN.colors.gold }}>
                  {spinStatus?.spinAvailableToday === false ? 'Spin & Win' : 'Spin the wheel'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        <RewardsSummaryCard
          referrals={referrals}
          cashbackDetails={{ cashbackRate, ...cashbackDetails }}
          onGetMoreCashback={() => router.push(path.REWARDS_BENEFITS)}
          onReferralsPress={openReferral}
        />

        <View className="mt-8">
          <PointsSeasonCards
            leaderboardPosition={isLocalRewardsPreview ? undefined : points.leaderboardPosition}
            onHowToEarn={() => setIsPointsSheetOpen(true)}
            onLeaderboard={() => router.push(path.POINTS_LEADERBOARD)}
          />
        </View>

        <View className="mt-8">
          <TierBenefitsGrid
            currentTier={currentTier}
            actualSubscriptionDiscountRate={rewardsData?.subscriptionDiscountRate ?? 0}
            subscriptionCategoryRates={rewardsData?.subscriptionCategoryRates}
            cashbackRate={cashbackRate}
            {...cashbackDetails}
            {...benefitRates}
            yieldBoostBalanceCap={rewardsData?.yieldBoostBalanceCap ?? 0}
            onGetMoreCashback={() => router.push(path.REWARDS_BENEFITS)}
            onReferralsPress={openReferral}
            onUpgradeSubscriptionTier={handleUpgradeTier}
            aiApi={
              aiApi?.available
                ? {
                    cashbackRate: aiApi.cashbackRate,
                    isNew: aiApi.keys.length === 0,
                    onPress: () => {
                      track(TRACKING_EVENTS.AI_API_BENEFIT_PRESSED, {
                        has_keys: aiApi.keys.length > 0,
                      });
                      router.push(path.AI_API);
                    },
                  }
                : undefined
            }
          />
        </View>

        {/* Two cards for the same job, and which one shows is decided by
            whether points still unlock a tier.

            v2's card offers a points bar and a FUSE "shortcut". Under v3 the
            first of those climbs toward something points no longer grant, and
            the second is a year-long lock with a price — so once
            `pointsUnlockEnabled` is off, that card advertises a route the
            backend refuses, and the membership teaser takes its place. */}
        {showJoinClubCard &&
        (joinClubTier === RewardsTier.PRIME || joinClubTier === RewardsTier.ULTRA) ? (
          <View className="mt-8 px-4">
            <JoinTierClubCard
              tier={joinClubTier}
              onTrial={isTierOnTrial(membership, joinClubTier)}
              onPress={() =>
                router.push({
                  pathname: '/rewards/benefits',
                  params: { tier: joinClubTier },
                })
              }
            />
          </View>
        ) : showTierUpgradeCard ? (
          <View className="mt-8 px-4">
            <TierUpgradeCard
              currentPoints={totalPoints}
              targetPoints={targetPoints}
              nextTier={nextTier}
              skipLine={skipLine}
              onUpgradeTier={() => handleUpgradeTier(nextTier)}
            />
          </View>
        ) : null}
      </View>

      <ReferralProgramModalNew
        isOpen={isReferralModalOpen}
        onClose={() => setIsReferralModalOpen(false)}
      />
      <TierMembershipSheet open={isMembershipSheetOpen} onOpenChange={setIsMembershipSheetOpen} />
      <TierPointsSheet
        open={isPointsSheetOpen}
        onOpenChange={setIsPointsSheetOpen}
        summary={rewardsData ? { totalPoints, progress: pointsProgress } : undefined}
      />
    </PageLayout>
  );
}
