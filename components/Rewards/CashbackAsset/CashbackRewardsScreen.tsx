import { Fragment, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { Redirect, router } from 'expo-router';
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Clock } from 'lucide-react-native';

import { BALANCE_VALUE_STYLE } from '@/components/BalanceHeadline';
import GreenStatsCard from '@/components/GreenStatsCard';
import PageLayout from '@/components/PageLayout';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import {
  useCashbackAsset,
  useCashbackAssetRewards,
  useClaimCashbackAssetRewards,
} from '@/hooks/useCashbackAsset';
import { track } from '@/lib/analytics';
import {
  type CashbackClaimPlan,
  cashbackClaimPlan,
  cashbackPickPrompt,
  cashbackRewardsTotalUsd,
  cashbackTxUrl,
  fillCashbackAssetCopy,
  formatPercent,
  formatRewardUsd,
  formatTokenAmount,
  isCashbackRewardsEmpty,
  joinNames,
  readCashbackClaimError,
} from '@/lib/cashbackAsset';
import { isLocalRewardsPreview } from '@/lib/localRewardsPreview';
import { CASHBACK_ASSET_ERROR_CODES } from '@/lib/types/cashback-asset';
import { cn } from '@/lib/utils';

import CashbackAssetIcon from './CashbackAssetIcon';
import CashbackRewardsSheet, { SheetMark } from './CashbackRewardsSheet';

import type {
  AvailableCashbackAssetRewards,
  CashbackAssetClaimResult,
  CashbackAssetKey,
  CashbackAssetPendingGroup,
  CashbackAssetRewardGroup,
} from '@/lib/types/cashback-asset';

const BRAND = '#94F27F';
const AMBER = '#FFD151';
/** The claim sheets' asset list takes at most this share of the window, then scrolls. */
const CLAIM_LIST_MAX_SHARE = 0.4;

type Claim = { scope: 'all' | 'asset'; asset?: CashbackAssetKey };
type ClaimStage =
  /** `changed`: shown again because more turned ready than the user confirmed. */
  | { stage: 'confirm'; plan: CashbackClaimPlan; changed?: boolean }
  | { stage: 'success'; result: CashbackAssetClaimResult }
  | { stage: 'failure'; plan: CashbackClaimPlan };

/**
 * Your rewards, opened from the Rewards tab: what is ready in total and per asset, each with its
 * APY; what is pending and why (converting, or the stock market is closed);
 * the asset new cashback is paid in, with a way to change it; and the claim
 * itself — confirm, then the amount claimed with a link to the transfer, or
 * a retry when it did not go through.
 *
 * The breakdown is also shown before the user earns their first reward.
 * Amounts and claim rules come from the API.
 */
export default function CashbackRewardsScreen() {
  const { rewards, data, isLoading, isError, refetch } = useCashbackAssetRewards();
  const viewed = useRef(false);

  useEffect(() => {
    if (isLocalRewardsPreview || !rewards || viewed.current) return;
    viewed.current = true;
    track(TRACKING_EVENTS.CASHBACK_ASSET_REWARDS_VIEWED, {
      ready_usd: rewards.readyUsd,
      pending_usd: rewards.pendingUsd,
      processing_usd: rewards.processingUsd,
      held_usd: rewards.heldUsd ?? 0,
      current: rewards.current.asset,
      empty: isCashbackRewardsEmpty(rewards),
    });
  }, [rewards]);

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
            Your rewards could not be loaded.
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
        <Header title={rewards.copy.rewardsTitle} />
        <RewardsBody rewards={rewards} />
      </View>
    </PageLayout>
  );
}

function Header({ title }: { title: string }) {
  return (
    <View className="mt-6 min-h-11 flex-row items-center px-4">
      <BackButton
        variant="header"
        fallbackHref={path.REWARDS}
        icon={<ChevronLeft size={20} color="#FFFFFF" />}
      />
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

function RewardsTotal({ rewards }: { rewards: AvailableCashbackAssetRewards }) {
  return (
    <View className="items-center gap-1 py-1">
      <Text className="text-base text-white/70" style={styles.regular}>
        Total rewards
      </Text>
      <Text
        className="max-w-full font-semibold leading-[54px]"
        style={BALANCE_VALUE_STYLE}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {formatRewardUsd(cashbackRewardsTotalUsd(rewards))}
      </Text>
    </View>
  );
}

function RewardAmounts({ rewards }: { rewards: AvailableCashbackAssetRewards }) {
  const amounts = [
    { label: rewards.copy.readyLabel, usd: rewards.readyUsd },
    { label: rewards.copy.pendingSection, usd: rewards.pendingUsd },
  ];

  return (
    <GreenStatsCard>
      <View className="min-h-24 flex-row">
        {amounts.map(({ label, usd }, index) => (
          <View
            key={index}
            className={cn(
              'min-w-0 flex-1 items-center justify-center gap-2.5 px-2 py-3',
              index > 0 && 'border-l border-white/10',
            )}
          >
            <Text className="text-center text-base leading-5 text-white/70" style={styles.regular}>
              {label}
            </Text>
            <Text
              className="max-w-full text-center text-[26px] font-semibold leading-8 text-white"
              style={styles.semibold}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {formatRewardUsd(usd)}
            </Text>
          </View>
        ))}
      </View>
    </GreenStatsCard>
  );
}

function RewardsBody({ rewards }: { rewards: AvailableCashbackAssetRewards }) {
  const copy = rewards.copy;
  // The asset row always says what new cashback is paid in; it opens the
  // picker only once the picker's own answer says the user has it.
  const { available: pickerAvailable } = useCashbackAsset({ enabled: !isLocalRewardsPreview });
  const canPick = isLocalRewardsPreview || pickerAvailable;
  const { refetch: refetchRewards } = useCashbackAssetRewards();
  const claimMutation = useClaimCashbackAssetRewards();
  const [claim, setClaim] = useState<Claim | null>(null);
  const [sheet, setSheet] = useState<ClaimStage | null>(null);
  // Reading what is ready now, after a claim refused for asking for less.
  const [rechecking, setRechecking] = useState(false);
  const busy = claimMutation.isPending || rechecking;
  const [pendingInfo, setPendingInfo] = useState<CashbackAssetPendingGroup | null>(null);

  const all = cashbackClaimPlan(rewards);
  const prompt = cashbackPickPrompt(rewards);
  const openPicker = () => router.push(path.CASHBACK_ASSET);
  const claimAllLabel =
    all.usd > 0
      ? fillCashbackAssetCopy(copy.claimConfirmLabel, { amount: formatRewardUsd(all.usd) })
      : 'No rewards to claim';
  const openClaim = (next: Claim) => {
    const plan = cashbackClaimPlan(rewards, next.asset);
    if (plan.blocked) return;
    setClaim(next);
    setSheet({ stage: 'confirm', plan });
  };
  /**
   * More turned ready than the confirmed total, so the server claimed nothing:
   * read what is ready now and confirm again with the new total, or show the
   * failure when it cannot be read or can no longer be claimed.
   */
  const confirmAgain = async (current: Claim, plan: CashbackClaimPlan) => {
    setRechecking(true);
    try {
      const fresh = await refetchRewards();
      const view = !fresh.isError && fresh.data?.available ? fresh.data : undefined;
      const next = view ? cashbackClaimPlan(view, current.asset) : undefined;
      setSheet(
        next && !next.blocked
          ? { stage: 'confirm', plan: next, changed: true }
          : { stage: 'failure', plan },
      );
    } finally {
      setRechecking(false);
    }
  };
  const runClaim = (plan: CashbackClaimPlan) => {
    if (isLocalRewardsPreview || !claim || busy) return;
    const current = claim;
    claimMutation.mutate(
      {
        // Exactly the assets the confirmation showed: one that turns ready
        // while the sheet is open is not claimed without being shown.
        assets: plan.groups.map(group => group.asset),
        scope: claim.scope,
        usd: plan.usd,
      },
      {
        // Nothing sent at all reads as the failure it is, with its retry;
        // a partial failure shows what was sent and what is claimable again.
        onSuccess: result =>
          setSheet(
            result.claimedUsd + result.processingUsd > 0
              ? { stage: 'success', result }
              : { stage: 'failure', plan },
          ),
        onError: async error => {
          const reason = await readCashbackClaimError(error);
          if (reason.code === CASHBACK_ASSET_ERROR_CODES.CLAIM_CHANGED) {
            await confirmAgain(current, plan);
          } else {
            setSheet({ stage: 'failure', plan });
          }
        },
      },
    );
  };
  const closeSheet = () => {
    if (busy) return;
    setSheet(null);
    setClaim(null);
  };

  return (
    <>
      <ScrollView
        contentContainerClassName="gap-5 px-4 pb-8 pt-5"
        showsVerticalScrollIndicator={false}
      >
        <RewardsTotal rewards={rewards} />
        {isLocalRewardsPreview && (
          <Text className="text-center text-sm text-white/60">
            Preview data. Claims are disabled.
          </Text>
        )}
        {prompt?.kind === 'held' ? (
          <View className="gap-4 rounded-[20px] bg-card px-4 py-4">
            <View className="flex-row items-start gap-3">
              <View className="h-10 w-10 items-center justify-center rounded-full bg-[#FFD151]/20">
                <Clock size={18} color={AMBER} />
              </View>
              <View className="min-w-0 flex-1 gap-1">
                <Text
                  className="text-base font-semibold leading-[22px] text-white"
                  style={styles.semibold}
                >
                  {prompt.title}
                </Text>
                <Text className="text-[13px] leading-[18px] text-white/60" style={styles.regular}>
                  {prompt.body}
                </Text>
              </View>
            </View>
            <Button
              variant="brand"
              className="h-12 rounded-full"
              disabled={!canPick}
              onPress={openPicker}
            >
              <Text className="text-base font-semibold text-black" style={styles.semibold}>
                {prompt.button}
              </Text>
            </Button>
          </View>
        ) : null}
        <RewardAmounts rewards={rewards} />

        {/* Keyed by state: on web a changed class can keep the old one beside it. */}
        <Button
          key={all.blocked ? 'claim-all-off' : 'claim-all-on'}
          size="lg"
          className={cn('h-14 w-full rounded-full', all.blocked ? 'bg-white/10' : 'bg-white')}
          disabled={!!all.blocked}
          onPress={() => openClaim({ scope: 'all' })}
          accessibilityLabel={claimAllLabel}
        >
          <Text
            className={cn('text-lg font-semibold', all.blocked ? 'text-white/70' : 'text-black')}
          >
            {claimAllLabel}
          </Text>
        </Button>
        {all.blocked === 'below_minimum' ? (
          <Text
            className="text-center text-[13px] leading-[18px] text-white/60"
            style={styles.regular}
          >
            {fillCashbackAssetCopy(copy.minClaimNote, {
              min: formatRewardUsd(rewards.minClaimUsd),
              amount: formatRewardUsd(all.usd),
            })}
          </Text>
        ) : null}

        {prompt?.kind === 'cutoff' ? (
          <Pressable
            onPress={openPicker}
            disabled={!canPick}
            accessibilityRole={canPick ? 'button' : undefined}
            className="flex-row items-center gap-3 rounded-[20px] bg-[#FFD151]/10 px-4 py-3.5 active:opacity-80"
          >
            <Clock size={18} color={AMBER} />
            <Text
              className="min-w-0 flex-1 text-[13px] leading-[18px] text-white/80"
              style={styles.regular}
            >
              {prompt.body}
            </Text>
            {canPick ? <ChevronRight size={18} color="rgba(255,255,255,0.6)" /> : null}
          </Pressable>
        ) : null}

        <Pressable
          onPress={openPicker}
          disabled={!canPick}
          accessibilityRole={canPick ? 'button' : undefined}
          className="flex-row items-center gap-3 rounded-[20px] bg-card px-4 py-4 active:opacity-80"
        >
          <CashbackAssetIcon asset={rewards.current.asset} size={40} showStockLogo />
          <View className="min-w-0 flex-1">
            <Text
              className="text-base font-semibold leading-[22px] text-white"
              style={styles.semibold}
              numberOfLines={2}
            >
              {fillCashbackAssetCopy(copy.assetRowTitle, { asset: rewards.current.label })}
            </Text>
            <Text className="text-[13px] leading-[18px] text-white/60" style={styles.regular}>
              {rewards.current.feeFree
                ? copy.assetRowFeeFree
                : fillCashbackAssetCopy(copy.assetRowPartial, {
                    percent: formatPercent(rewards.current.userPercent, false),
                  })}
            </Text>
          </View>
          {canPick ? (
            <>
              <Text className="text-sm font-medium text-white/70" style={styles.medium}>
                {copy.changeLabel}
              </Text>
              <ChevronRight size={18} color="rgba(255,255,255,0.6)" />
            </>
          ) : null}
        </Pressable>

        {rewards.claimable.length > 0 ? (
          <Section title={copy.readyLabel}>
            {rewards.claimable.map((group, row) => {
              const plan = cashbackClaimPlan(rewards, group.asset);
              return (
                <RewardRow
                  key={`${group.asset}-${group.payoutToken}`}
                  divider={row > 0}
                  group={group}
                  apyTag={
                    group.apyPercent !== null
                      ? fillCashbackAssetCopy(copy.apyTag, {
                          apy: formatPercent(group.apyPercent, false),
                        })
                      : null
                  }
                  right={
                    <Pressable
                      onPress={() => openClaim({ scope: 'asset', asset: group.asset })}
                      disabled={!!plan.blocked}
                      accessibilityRole="button"
                      accessibilityLabel={`${copy.claimLabel} ${group.label}`}
                      className={cn(
                        'rounded-full bg-white/[0.12] px-3.5 py-2',
                        plan.blocked ? 'opacity-40' : 'active:opacity-70',
                      )}
                    >
                      <Text
                        className="text-[14px] font-semibold text-white"
                        style={styles.semibold}
                      >
                        {copy.claimLabel}
                      </Text>
                    </Pressable>
                  }
                />
              );
            })}
          </Section>
        ) : null}

        {rewards.pending.length > 0 || rewards.processing.length > 0 ? (
          <Section title={copy.pendingSection}>
            {rewards.pending.map((group, row) => {
              const marketClosed = group.reason === 'market_closed';
              return (
                <Pressable
                  key={`pending-${group.asset}-${group.payoutToken}`}
                  className={cn('active:opacity-80', row > 0 && 'border-t border-white/5')}
                  onPress={() => {
                    if (!isLocalRewardsPreview) {
                      track(TRACKING_EVENTS.CASHBACK_ASSET_PENDING_INFO_OPENED, {
                        asset: group.asset,
                        reason: group.reason,
                      });
                    }
                    setPendingInfo(group);
                  }}
                  accessibilityRole="button"
                >
                  <View className="flex-row items-center gap-3 px-4 py-3.5">
                    <CashbackAssetIcon asset={group.asset} size={40} />
                    <View className="min-w-0 flex-1 items-start gap-1">
                      <Text
                        className="text-base font-semibold leading-5 text-white"
                        style={styles.semibold}
                      >
                        {group.label}
                      </Text>
                      <Tag tone="amber">
                        {marketClosed ? copy.marketClosedTag : copy.convertingTag}
                      </Tag>
                    </View>
                    <View className="items-end gap-1">
                      <Text
                        className="text-base font-semibold leading-5 text-white"
                        style={styles.semibold}
                      >
                        {formatRewardUsd(group.usd)}
                      </Text>
                      <Text className="text-[13px] leading-4 text-white/60" style={styles.regular}>
                        {copy.pendingStatus}
                      </Text>
                    </View>
                  </View>
                  <View className="border-t border-white/5 px-4 pb-3.5 pt-3">
                    <Text
                      className="text-[13px] leading-[18px] text-white/60"
                      style={styles.regular}
                    >
                      {fillCashbackAssetCopy(
                        marketClosed ? copy.marketClosedNote : copy.convertingNote,
                        {
                          asset: group.label,
                        },
                      )}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
            {rewards.processing.map((group, row) => (
              <View key={`processing-${group.asset}-${group.payoutToken}`}>
                <RewardRow
                  divider={row > 0 || rewards.pending.length > 0}
                  group={group}
                  apyTag={null}
                  statusTag={copy.statusProcessing}
                  right={null}
                />
                <View className="mx-4 border-t border-white/5 pb-4 pt-3">
                  <Text className="text-[13px] leading-[18px] text-white/60" style={styles.regular}>
                    {copy.processingNote}
                  </Text>
                </View>
              </View>
            ))}
          </Section>
        ) : null}

        <Pressable
          onPress={() => router.push(path.CASHBACK_REWARDS_HISTORY)}
          accessibilityRole="button"
          className="flex-row items-center rounded-[20px] bg-card px-4 py-[18px] active:opacity-80"
        >
          <Text
            className="flex-1 text-[16px] font-semibold leading-6 text-white"
            style={styles.semibold}
          >
            {copy.historyLink}
          </Text>
          <ChevronRight size={18} color="rgba(255,255,255,0.6)" />
        </Pressable>

        <Text
          className="mt-5 text-center text-[13px] leading-[18px] text-white/40"
          style={styles.regular}
        >
          {copy.rewardsFootnote}
        </Text>
      </ScrollView>

      {sheet ? (
        <ClaimSheet
          rewards={rewards}
          claim={claim}
          sheet={sheet}
          pending={busy}
          onConfirm={runClaim}
          onClose={closeSheet}
        />
      ) : null}

      {pendingInfo ? (
        <CashbackRewardsSheet
          open
          onOpenChange={open => (open ? null : setPendingInfo(null))}
          icon={
            <SheetMark tone="pending">
              <Clock size={26} color={AMBER} />
            </SheetMark>
          }
          title={fillCashbackAssetCopy(copy.pendingSheetTitle, { asset: pendingInfo.label })}
          description={fillCashbackAssetCopy(
            pendingInfo.reason === 'market_closed' ? copy.marketClosedBody : copy.convertingBody,
            { amount: formatRewardUsd(pendingInfo.usd), asset: pendingInfo.label },
          )}
        >
          <Button
            variant="brand"
            className="h-14 rounded-full"
            onPress={() => setPendingInfo(null)}
          >
            <Text className="text-base font-semibold text-black" style={styles.semibold}>
              {copy.gotItLabel}
            </Text>
          </Button>
        </CashbackRewardsSheet>
      ) : null}
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3">
      <Text className="text-base text-white/50" style={styles.regular}>
        {title}
      </Text>
      <View className="overflow-hidden rounded-[20px] bg-card">{children}</View>
    </View>
  );
}

function Tag({ children, tone }: { children: React.ReactNode; tone: 'green' | 'amber' | 'muted' }) {
  return (
    <View
      className={cn(
        'rounded-md px-1.5 py-0.5',
        tone === 'green' && 'bg-brand/15',
        tone === 'amber' && 'bg-[#FFD151]/15',
        tone === 'muted' && 'bg-white/10',
      )}
    >
      <Text
        className={cn('font-medium', 'text-[12px] leading-4', tone === 'muted' && 'text-white/70')}
        style={[
          styles.medium,
          tone === 'green' ? { color: BRAND } : tone === 'amber' ? { color: AMBER } : null,
        ]}
      >
        {children}
      </Text>
    </View>
  );
}

function RewardRow({
  group,
  apyTag,
  statusTag,
  right,
  divider = false,
}: {
  group: CashbackAssetRewardGroup;
  apyTag: string | null;
  statusTag?: string;
  right: React.ReactNode;
  /** A hairline above: every row but a section's first. */
  divider?: boolean;
}) {
  return (
    <View
      className={cn(
        'flex-row items-center gap-3 px-4 py-3.5',
        divider && 'border-t border-white/5',
      )}
    >
      <CashbackAssetIcon asset={group.asset} size={40} />
      <View className="min-w-0 flex-1 items-start gap-1">
        <Text
          className="text-base font-semibold leading-5 text-white"
          style={styles.semibold}
          numberOfLines={1}
        >
          {group.label}
        </Text>
        {apyTag ? <Tag tone="green">{apyTag}</Tag> : null}
        {statusTag ? <Tag tone="muted">{statusTag}</Tag> : null}
      </View>
      <View className="items-end gap-1">
        <Text className="text-base font-semibold leading-5 text-white" style={styles.semibold}>
          {formatRewardUsd(group.usd)}
        </Text>
        <Text className="text-[13px] leading-4 text-white/60" style={styles.regular}>
          {formatTokenAmount(group.tokenAmount, group.payoutToken)}
        </Text>
      </View>
      {right}
    </View>
  );
}

/**
 * The assets in a claim, with their token amounts: rows only (no rules, as
 * Eli's sheets), the caller frames them. A claim of many assets scrolls inside
 * a capped height, so the total and the buttons below stay on screen.
 */
function ClaimList({
  rows,
}: {
  rows: {
    asset: CashbackAssetKey;
    label: string;
    tokenAmount: string;
    payoutToken: string;
    usd: number;
  }[];
}) {
  const { height } = useWindowDimensions();
  return (
    <ScrollView
      style={{ maxHeight: Math.round(height * CLAIM_LIST_MAX_SHARE) }}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
      bounces={false}
    >
      {rows.map(row => (
        <View
          key={`${row.asset}-${row.payoutToken}`}
          className="flex-row items-center gap-3 px-4 py-3"
        >
          <CashbackAssetIcon asset={row.asset} size={36} />
          <Text
            className="flex-1 text-[16px] font-semibold text-white"
            style={styles.semibold}
            numberOfLines={1}
          >
            {row.label}
          </Text>
          <View className="items-end">
            <Text className="text-[15px] font-semibold text-white" style={styles.semibold}>
              {formatTokenAmount(row.tokenAmount, row.payoutToken)}
            </Text>
            <Text className="text-[12px] text-white/50" style={styles.regular}>
              {formatRewardUsd(row.usd)}
            </Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function ClaimSheet({
  rewards,
  claim,
  sheet,
  pending,
  onConfirm,
  onClose,
}: {
  rewards: AvailableCashbackAssetRewards;
  claim: Claim | null;
  sheet: ClaimStage;
  pending: boolean;
  onConfirm: (plan: CashbackClaimPlan) => void;
  onClose: () => void;
}) {
  const copy = rewards.copy;
  const onOpenChange = (open: boolean) => (open ? null : onClose());

  if (sheet.stage === 'success') {
    const { result } = sheet;
    const sent = result.results.filter(entry => entry.status !== 'failed');
    const failed = result.results.filter(entry => entry.status === 'failed');
    const amount = formatRewardUsd(result.claimedUsd + result.processingUsd);
    const transfer = sent.find(entry => entry.txHash && entry.chainId);
    const link = cashbackTxUrl(transfer?.chainId, transfer?.txHash);
    return (
      <CashbackRewardsSheet
        open
        onOpenChange={onOpenChange}
        icon={
          <SheetMark tone="success">
            <Check size={26} color={BRAND} strokeWidth={2.5} />
          </SheetMark>
        }
        title={copy.successTitle}
        description={fillCashbackAssetCopy(copy.successSubtitle, { amount })}
      >
        {/* Keyed by stage, so no element is reused across stages (web keeps stale classes). */}
        <Fragment key="success">
          <View className="overflow-hidden rounded-[20px] bg-white/5">
            <ClaimList rows={sent} />
          </View>
          {result.processingUsd > 0 ? (
            <Text
              className="text-center text-[13px] leading-[18px] text-white/60"
              style={styles.regular}
            >
              {copy.processingNote}
            </Text>
          ) : null}
          {result.failedUsd > 0 ? (
            <Text
              className="text-center text-[13px] leading-[18px] text-white/60"
              style={styles.regular}
            >
              {fillCashbackAssetCopy(copy.claimPartialNote, {
                amount: formatRewardUsd(result.failedUsd),
                assets: joinNames(failed.map(entry => entry.label)),
              })}
            </Text>
          ) : null}
          {link ? (
            <Pressable
              accessibilityRole="link"
              className="flex-row items-center justify-center gap-1 py-2"
              onPress={() =>
                Linking.openURL(link).catch(() =>
                  Toast.show({ type: 'error', text1: 'Couldn’t open the transaction' }),
                )
              }
            >
              <Text className="text-[15px] font-medium text-white underline" style={styles.medium}>
                {copy.viewTransactionLabel}
              </Text>
              <ArrowUpRight size={14} color="#FFFFFF" />
            </Pressable>
          ) : null}
          <Button variant="brand" className="h-14 rounded-full" onPress={onClose}>
            <Text className="text-base font-semibold text-black" style={styles.semibold}>
              {copy.successButton}
            </Text>
          </Button>
        </Fragment>
      </CashbackRewardsSheet>
    );
  }

  if (sheet.stage === 'failure') {
    return (
      <CashbackRewardsSheet
        open
        onOpenChange={onOpenChange}
        icon={
          <SheetMark tone="error">
            <Text className="text-[24px] font-semibold text-red-400" style={styles.semibold}>
              !
            </Text>
          </SheetMark>
        }
        title={copy.failureTitle}
        description={copy.failureBody}
      >
        {/* Keyed by stage, so no element is reused across stages (web keeps stale classes). */}
        <Fragment key="failure">
          <Button
            variant="brand"
            className="h-14 rounded-full"
            disabled={pending}
            onPress={() => onConfirm(sheet.plan)}
          >
            {pending ? (
              <ActivityIndicator color="#000000" />
            ) : (
              <Text className="text-base font-semibold text-black" style={styles.semibold}>
                {copy.retryLabel}
              </Text>
            )}
          </Button>
          <Button
            variant="secondary"
            className="h-14 rounded-full border-0 bg-white/10"
            onPress={onClose}
          >
            <Text className="text-base font-semibold text-white" style={styles.semibold}>
              {copy.closeLabel}
            </Text>
          </Button>
        </Fragment>
      </CashbackRewardsSheet>
    );
  }

  const { plan } = sheet;
  const one = claim?.scope === 'asset' ? plan.groups[0] : undefined;
  return (
    <CashbackRewardsSheet
      open
      onOpenChange={onOpenChange}
      title={copy.claimTitle}
      description={
        one
          ? fillCashbackAssetCopy(copy.claimOneSubtitle, { asset: one.label })
          : copy.claimAllSubtitle
      }
    >
      {/* Keyed by stage, so no element is reused across stages (web keeps stale classes). */}
      <Fragment key="confirm">
        <View className="overflow-hidden rounded-[20px] bg-white/5">
          <ClaimList rows={plan.groups} />
          <View className="flex-row items-center justify-between border-t border-white/10 px-4 py-4">
            <Text className="text-[16px] text-white/60" style={styles.regular}>
              {copy.totalLabel}
            </Text>
            <Text className="text-[20px] font-semibold text-white" style={styles.semibold}>
              {formatRewardUsd(plan.usd)}
            </Text>
          </View>
        </View>
        <Text
          className="text-center text-[13px] leading-[18px] text-white/60"
          style={styles.regular}
        >
          {sheet.changed
            ? copy.claimChangedNote
            : rewards.pendingUsd > 0
              ? fillCashbackAssetCopy(copy.claimPendingNote, {
                  pending: formatRewardUsd(rewards.pendingUsd),
                })
              : copy.claimNote}
        </Text>
        <Button
          variant="brand"
          className="h-14 rounded-full"
          disabled={pending}
          onPress={() => onConfirm(plan)}
        >
          {pending ? (
            <ActivityIndicator color="#000000" />
          ) : (
            <Text className="text-base font-semibold text-black" style={styles.semibold}>
              {fillCashbackAssetCopy(copy.claimConfirmLabel, { amount: formatRewardUsd(plan.usd) })}
            </Text>
          )}
        </Button>
        <Button
          variant="secondary"
          className="h-14 rounded-full border-0 bg-white/10"
          disabled={pending}
          onPress={onClose}
        >
          <Text className="text-base font-semibold text-white" style={styles.semibold}>
            {copy.cancelLabel}
          </Text>
        </Button>
      </Fragment>
    </CashbackRewardsSheet>
  );
}

const styles = StyleSheet.create({
  regular: { fontFamily: 'MonaSans_400Regular' },
  medium: { fontFamily: 'MonaSans_500Medium', fontWeight: 'normal' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});
