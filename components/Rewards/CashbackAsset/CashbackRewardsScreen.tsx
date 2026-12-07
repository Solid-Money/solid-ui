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
import { ArrowUpRight, Check, ChevronRight, Clock } from 'lucide-react-native';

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
  cashbackTxUrl,
  fillCashbackAssetCopy,
  formatPercent,
  formatRewardUsd,
  formatTokenAmount,
  isCashbackRewardsEmpty,
  joinNames,
  readCashbackClaimError,
} from '@/lib/cashbackAsset';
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
 * Your rewards (T-506, Eli's design), opened from the Rewards tab's "Rewards
 * to claim" card: what is ready to claim in total and per asset, each with its
 * APY; what is pending and why (converting, or the stock market is closed);
 * the asset new cashback is paid in, with a way to change it; and the claim
 * itself — confirm, then the amount claimed with a link to the transfer, or
 * a retry when it did not go through.
 *
 * Below the minimum claim the button is disabled and says so. With nothing
 * earned yet the screen asks the user to pick an asset and invite friends.
 * Every number, rule and line of text comes from the API.
 */
export default function CashbackRewardsScreen() {
  const { rewards, data, isLoading, isError, refetch } = useCashbackAssetRewards();
  const viewed = useRef(false);

  useEffect(() => {
    if (!rewards || viewed.current) return;
    viewed.current = true;
    track(TRACKING_EVENTS.CASHBACK_ASSET_REWARDS_VIEWED, {
      ready_usd: rewards.readyUsd,
      pending_usd: rewards.pendingUsd,
      processing_usd: rewards.processingUsd,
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
        {isCashbackRewardsEmpty(rewards) ? (
          <EmptyRewards rewards={rewards} />
        ) : (
          <RewardsBody rewards={rewards} />
        )}
      </View>
    </PageLayout>
  );
}

function Header({ title }: { title: string }) {
  return (
    <View className="min-h-[64px] flex-row items-center px-4">
      <BackButton variant="header" fallbackHref={path.REWARDS as string} />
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

function ReadyTotal({ rewards }: { rewards: AvailableCashbackAssetRewards }) {
  return (
    <View className="items-center gap-1 pt-4">
      <Text className="text-[16px] leading-6 text-white/60" style={styles.regular}>
        {rewards.copy.readyLabel}
      </Text>
      <Text className="text-[44px] font-semibold leading-[52px] text-white" style={styles.semibold}>
        {formatRewardUsd(rewards.readyUsd)}
      </Text>
      {rewards.pendingUsd > 0 ? (
        <View className="mt-1 flex-row items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5">
          <View className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: AMBER }} />
          <Text className="text-[13px] font-medium leading-4 text-white/80" style={styles.medium}>
            {fillCashbackAssetCopy(rewards.copy.pendingPill, {
              amount: formatRewardUsd(rewards.pendingUsd),
            })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function EmptyRewards({ rewards }: { rewards: AvailableCashbackAssetRewards }) {
  // The pick button needs the picker's own answer: hidden while it loads, if
  // it could not be read, or if it says the user does not have it.
  const { state, available: canPick } = useCashbackAsset();
  const copy = rewards.copy;
  // The marks of the first assets the user can pick, as in Eli's empty state.
  const marks = (state?.assets ?? []).filter(entry => entry.available).slice(0, 4);
  return (
    <View className="flex-1 px-4">
      <ReadyTotal rewards={rewards} />
      <View className="mt-8 items-center gap-3 rounded-[20px] bg-card px-6 py-7">
        {marks.length > 0 ? (
          <View className="flex-row gap-2">
            {marks.map(entry => (
              <CashbackAssetIcon key={entry.key} asset={entry.key} size={40} />
            ))}
          </View>
        ) : null}
        <Text
          className="text-center text-[20px] font-semibold leading-7 text-white"
          style={styles.semibold}
        >
          {copy.emptyTitle}
        </Text>
        <Text
          className="text-center text-[15px] leading-[22px] text-white/60"
          style={styles.regular}
        >
          {copy.emptyBody}
        </Text>
      </View>
      <View className="flex-1" />
      <View className="gap-3 pb-6">
        {canPick ? (
          <Button
            className="h-14 rounded-full bg-white"
            onPress={() => router.push(path.CASHBACK_ASSET)}
          >
            <Text className="text-base font-semibold text-black" style={styles.semibold}>
              {copy.emptyPickButton}
            </Text>
          </Button>
        ) : null}
        <Button
          variant="secondary"
          className="h-14 rounded-full border-0 bg-card"
          onPress={() => router.navigate(path.REFERRAL_PROGRAM)}
        >
          <Text className="text-base font-semibold text-white" style={styles.semibold}>
            {copy.emptyInviteButton}
          </Text>
        </Button>
      </View>
    </View>
  );
}

function RewardsBody({ rewards }: { rewards: AvailableCashbackAssetRewards }) {
  const copy = rewards.copy;
  // The asset row always says what new cashback is paid in; it opens the
  // picker only once the picker's own answer says the user has it.
  const { available: canPick } = useCashbackAsset();
  const { refetch: refetchRewards } = useCashbackAssetRewards();
  const claimMutation = useClaimCashbackAssetRewards();
  const [claim, setClaim] = useState<Claim | null>(null);
  const [sheet, setSheet] = useState<ClaimStage | null>(null);
  // Reading what is ready now, after a claim refused for asking for less.
  const [rechecking, setRechecking] = useState(false);
  const busy = claimMutation.isPending || rechecking;
  const [pendingInfo, setPendingInfo] = useState<CashbackAssetPendingGroup | null>(null);

  const all = cashbackClaimPlan(rewards);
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
    if (!claim || busy) return;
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
      <ScrollView contentContainerClassName="gap-3 px-4 pb-8" showsVerticalScrollIndicator={false}>
        <ReadyTotal rewards={rewards} />

        {/* Keyed by state: on web a changed class can keep the old one beside it. */}
        <Button
          key={all.blocked ? 'claim-all-off' : 'claim-all-on'}
          className={
            all.blocked ? 'mt-4 h-14 rounded-full bg-white/10' : 'mt-4 h-14 rounded-full bg-white'
          }
          disabled={!!all.blocked}
          onPress={() => openClaim({ scope: 'all' })}
          accessibilityLabel={copy.claimAllLabel}
        >
          <Text
            className={
              all.blocked
                ? 'text-base font-semibold text-white/40'
                : 'text-base font-semibold text-black'
            }
            style={styles.semibold}
          >
            {copy.claimAllLabel}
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

        <Pressable
          onPress={() => router.push(path.CASHBACK_ASSET)}
          disabled={!canPick}
          accessibilityRole={canPick ? 'button' : undefined}
          className="mt-3 flex-row items-center gap-3 rounded-[20px] bg-card px-4 py-4 active:opacity-80"
        >
          <CashbackAssetIcon asset={rewards.current.asset} size={40} />
          <View className="min-w-0 flex-1">
            <Text
              className="text-[15px] font-semibold leading-[22px] text-white"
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
              <Text className="text-[15px] font-medium text-white/80" style={styles.medium}>
                {copy.changeLabel}
              </Text>
              <ChevronRight size={18} color="rgba(255,255,255,0.8)" />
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
                        'rounded-full bg-white/10 px-4 py-2',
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
                    track(TRACKING_EVENTS.CASHBACK_ASSET_PENDING_INFO_OPENED, {
                      asset: group.asset,
                      reason: group.reason,
                    });
                    setPendingInfo(group);
                  }}
                  accessibilityRole="button"
                >
                  <View className="flex-row items-center gap-3 px-4 py-4">
                    <CashbackAssetIcon asset={group.asset} size={40} />
                    <View className="min-w-0 flex-1 items-start gap-1">
                      <Text
                        className="text-[16px] font-semibold leading-6 text-white"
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
                        className="text-[16px] font-semibold leading-6 text-white"
                        style={styles.semibold}
                      >
                        {formatRewardUsd(group.usd)}
                      </Text>
                      <Text className="text-[13px] leading-4 text-white/50" style={styles.regular}>
                        {copy.pendingStatus}
                      </Text>
                    </View>
                  </View>
                  <View className="mx-4 border-t border-white/5 pb-4 pt-3">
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

        {rewards.hasHistory ? (
          <Pressable
            onPress={() => router.push(path.CASHBACK_REWARDS_HISTORY)}
            accessibilityRole="button"
            className="mt-3 flex-row items-center rounded-[20px] bg-card px-4 py-5 active:opacity-80"
          >
            <Text
              className="flex-1 text-[16px] font-semibold leading-6 text-white"
              style={styles.semibold}
            >
              {copy.historyLink}
            </Text>
            <ChevronRight size={18} color="rgba(255,255,255,0.8)" />
          </Pressable>
        ) : null}

        <Text
          className="mt-6 px-2 text-center text-[12px] leading-[18px] text-white/40"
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
    <View className="mt-5 gap-3">
      <Text className="px-1 text-[16px] leading-6 text-white/60" style={styles.regular}>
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
        'rounded-md px-2 py-0.5',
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
      className={cn('flex-row items-center gap-3 px-4 py-4', divider && 'border-t border-white/5')}
    >
      <CashbackAssetIcon asset={group.asset} size={40} />
      <View className="min-w-0 flex-1 items-start gap-1">
        <Text
          className="text-[16px] font-semibold leading-6 text-white"
          style={styles.semibold}
          numberOfLines={1}
        >
          {group.label}
        </Text>
        {apyTag ? <Tag tone="green">{apyTag}</Tag> : null}
        {statusTag ? <Tag tone="muted">{statusTag}</Tag> : null}
      </View>
      <View className="items-end gap-1">
        <Text className="text-[16px] font-semibold leading-6 text-white" style={styles.semibold}>
          {formatRewardUsd(group.usd)}
        </Text>
        <Text className="text-[13px] leading-4 text-white/50" style={styles.regular}>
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
