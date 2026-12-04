import React, { useEffect, useMemo } from 'react';
import { Linking, Pressable, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { ExternalLink } from 'lucide-react-native';

import { Text } from '@/components/ui/text';
import { useReferralCountdown } from '@/hooks/useReferralCountdown';
import { ReferralFriendStage, ReferralRewardListItem } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Dollars with the sign always leading — "$15", never "15$". */
export const formatUsdWhole = (value: number) =>
  `$${Math.round(value || 0).toLocaleString('en-US')}`;

/** Dollars with cents, sign leading. */
export const formatUsd = (value: number) =>
  `$${(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/** Compact dollars for inline progress — "$91" / "$91.50". */
const formatUsdCompact = (value: number) => {
  const amount = value || 0;
  return Number.isInteger(amount) ? formatUsdWhole(amount) : formatUsd(amount);
};

/**
 * What actually landed in the wallet — "3,719.31 FUSE".
 *
 * The reward is agreed in dollars and settled in a token, so a paid row that
 * only says "+$15" leaves the user unable to match it against the transfer they
 * can see on chain. Absent on rewards paid by a backend that predates the
 * FUSE switch, in which case the row just doesn't show this line.
 */
const formatPayoutToken = (item: ReferralRewardListItem) => {
  const amount = Number(item.payoutTokenAmount);
  if (!item.payoutToken || !Number.isFinite(amount) || amount <= 0) return null;
  return `${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${item.payoutToken}`;
};

const formatJoined = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `Joined ${date.toLocaleDateString('en-US', { month: 'short', day: '2-digit' })}`;
};

/**
 * Literal form of the `--referral-success` token. CSS variables don't resolve
 * in React Native `color` props, so icon tints need the resolved value; keep
 * this in step with the token in global.css.
 */
export const REFERRAL_SUCCESS_COLOR = '#68DB94';

/** Literal form of `--referral-progress`, for the same reason. */
const REFERRAL_PROGRESS_COLOR = '#6CC7FF';

type ChipTone = 'neutral' | 'progress' | 'success' | 'unlocking' | 'warning';

const CHIP_TONE: Record<ChipTone, { container: string; text: string }> = {
  neutral: { container: 'bg-white/[0.08]', text: 'text-white/60' },
  progress: { container: 'bg-referral-progress/[0.12]', text: 'text-referral-progress' },
  success: { container: 'bg-referral-success/[0.12]', text: 'text-referral-success' },
  unlocking: { container: 'bg-referral-unlocking/[0.12]', text: 'text-referral-unlocking' },
  warning: { container: 'bg-rewards/[0.12]', text: 'text-rewards' },
};

function Chip({
  tone,
  children,
  className,
}: {
  tone: ChipTone;
  children: React.ReactNode;
  className?: string;
}) {
  const style = CHIP_TONE[tone];
  return (
    <View
      className={cn(
        'items-center justify-center rounded-xl px-2 py-[5px]',
        style.container,
        className,
      )}
    >
      <Text className={cn('text-[11px] font-medium leading-[14px]', style.text)}>{children}</Text>
    </View>
  );
}

/**
 * Thin bar under the friend's name showing spend progress toward the bar.
 * Fills on mount so opening the screen reads as "here's how far along they are"
 * rather than a static number.
 */
function SpendProgress({ ratio, tone }: { ratio: number; tone: ChipTone }) {
  const width = useSharedValue(0);

  useEffect(() => {
    width.value = withDelay(
      120,
      withTiming(Math.min(1, Math.max(0, ratio)), {
        duration: 700,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      }),
    );
  }, [ratio, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: `${width.value * 100}%`,
  }));

  // The fill is itself an Animated.View, so its appearance goes through `style`
  // rather than className — see the note on the row below for why className is
  // inert on Reanimated components.
  return (
    <View className="h-[3px] w-full overflow-hidden rounded-full bg-white/10">
      <Animated.View
        style={[
          {
            height: '100%',
            borderRadius: 999,
            backgroundColor: tone === 'success' ? REFERRAL_SUCCESS_COLOR : REFERRAL_PROGRESS_COLOR,
          },
          animatedStyle,
        ]}
      />
    </View>
  );
}

interface StagePresentation {
  /** The coloured chip under the friend's details. */
  detail: { tone: ChipTone; label: string } | null;
  /** The lifecycle chip on the right. */
  lifecycle: { tone: ChipTone; label: string };
  /** Show the spend progress bar. */
  showProgress: boolean;
}

interface ReferralFriendRowProps {
  item: ReferralRewardListItem;
  index: number;
  /** Program-level targets, for rows the API sends without their own bar. */
  spendTargetUsd: number;
  merchantTarget: number;
  /** Spend a merchant needs before it counts toward the target, when the program has one. */
  minMerchantSpendUsd?: number;
  /** The purchase a qualified friend still needs to make before payout, when required. */
  activityMinPurchaseUsd?: number | null;
  /** Called when a countdown reaches zero, so the screen can re-fetch. */
  onPayoutDue?: () => void;
}

/** Shown to a referrer whose share of a friend's reward was withheld. */
export const REFERRER_REWARD_WITHHELD_NOTE =
  "Your friend got their reward; this one doesn't earn you one";

/**
 * Under a reward the backend reports as delayed (`payoutDelayed`): the payout is
 * late on Solid's side, it keeps being retried, and a push says when it lands.
 */
export const PAYOUT_DELAYED_NOTE =
  "The payout is delayed on our side. We retry daily and will notify you when it's paid";

/**
 * "$10 of this went to cover a reversed reward" — under a paid reward part or
 * all of which repaid one reversed after it was paid. Null when none of it did.
 */
export const debtOffsetNote = (item: ReferralRewardListItem): string | null => {
  const offsetUsd = item.debtOffsetUsd ?? 0;
  if (item.stage !== ReferralFriendStage.PAID || !(offsetUsd > 0)) return null;
  return offsetUsd >= item.rewardUsd
    ? 'All of this went to cover a reversed reward'
    : `${formatUsdCompact(offsetUsd)} of this went to cover a reversed reward`;
};

export default function ReferralFriendRow({
  item,
  index,
  spendTargetUsd: programSpendTargetUsd,
  merchantTarget: programMerchantTarget,
  minMerchantSpendUsd,
  activityMinPurchaseUsd,
  onPayoutDue,
}: ReferralFriendRowProps) {
  // The row's own bar when the API sends one: a friend who qualified before the
  // target moved is measured against the bar they cleared, not today's.
  const spendTargetUsd = item.spendTargetUsd ?? programSpendTargetUsd;
  const merchantTarget = item.merchantTarget ?? programMerchantTarget;

  // A delayed payout has no countdown: its ETA has passed, and running the
  // "paying out…" re-fetch for a payout retried daily would poll for hours.
  const isPayoutDelayed =
    item.stage === ReferralFriendStage.REWARD_UNLOCKING && !!item.payoutDelayed;
  const countdown = useReferralCountdown(
    item.stage === ReferralFriendStage.REWARD_UNLOCKING && !isPayoutDelayed
      ? item.payoutEtaAt
      : null,
  );

  // The countdown running out means the payout sweep is due — not that the
  // money has landed. Tell the screen to re-fetch and keep showing "Paying
  // out…" until the API reports PAID, so the UI never promises a payment the
  // backend hasn't made.
  const hasElapsed = countdown?.isElapsed ?? false;
  useEffect(() => {
    if (hasElapsed) onPayoutDue?.();
  }, [hasElapsed, onPayoutDue]);

  const presentation = useMemo<StagePresentation>(() => {
    const reward = formatUsdWhole(item.rewardUsd);

    switch (item.stage) {
      case ReferralFriendStage.PAID:
        return {
          detail: { tone: 'success', label: `Reward unlocked +${reward}` },
          lifecycle: { tone: 'success', label: 'Completed' },
          showProgress: false,
        };
      case ReferralFriendStage.REWARD_UNLOCKING:
        return {
          detail: isPayoutDelayed
            ? { tone: 'warning', label: `${reward} payout delayed` }
            : {
                tone: 'unlocking',
                label: hasElapsed
                  ? `${reward} paying out…`
                  : countdown
                    ? `${reward} unlocks in ${countdown.label}`
                    : `${reward} unlocking`,
              },
          lifecycle: { tone: 'success', label: 'Qualified' },
          showProgress: false,
        };
      case ReferralFriendStage.UNDER_REVIEW:
        return {
          detail: { tone: 'unlocking', label: `${reward} in review` },
          lifecycle: { tone: 'neutral', label: 'In review' },
          showProgress: false,
        };
      case ReferralFriendStage.SPENDING:
        return {
          detail: {
            tone: 'progress',
            label: `${formatUsdCompact(Math.max(0, spendTargetUsd - item.spendUsd))} to go`,
          },
          lifecycle: { tone: 'neutral', label: 'Pending' },
          showProgress: true,
        };
      case ReferralFriendStage.CARD_ORDERED:
        return {
          detail: { tone: 'warning', label: 'Card not active' },
          lifecycle: { tone: 'neutral', label: 'Pending' },
          showProgress: false,
        };
      case ReferralFriendStage.VERIFYING:
        return {
          detail: { tone: 'warning', label: 'Verifying' },
          lifecycle: { tone: 'neutral', label: 'Pending' },
          showProgress: false,
        };
      case ReferralFriendStage.EXPIRED:
        return {
          detail: null,
          lifecycle: { tone: 'neutral', label: 'Expired' },
          showProgress: false,
        };
      case ReferralFriendStage.REVERSED:
        // "Not eligible" rather than the ledger's "Reversed": the reward was
        // cancelled, or — for a withheld share — it went to the friend alone.
        return {
          detail: null,
          lifecycle: { tone: 'neutral', label: 'Not eligible' },
          showProgress: false,
        };
      case ReferralFriendStage.REGISTERED:
      default:
        return {
          detail: { tone: 'warning', label: 'No card' },
          lifecycle: { tone: 'neutral', label: 'Pending' },
          showProgress: false,
        };
    }
  }, [
    item.stage,
    item.rewardUsd,
    item.spendUsd,
    spendTargetUsd,
    countdown,
    hasElapsed,
    isPayoutDelayed,
  ]);

  const isPaidWithProof = item.stage === ReferralFriendStage.PAID && !!item.payoutTxUrl;

  const handleOpenPayout = () => {
    if (!item.payoutTxUrl) return;
    void Linking.openURL(item.payoutTxUrl).catch(error =>
      console.error('Failed to open referral payout transaction:', error),
    );
  };

  const spentLine =
    item.stage === ReferralFriendStage.REGISTERED || !item.hasActiveCard
      ? `${formatUsdCompact(item.spendUsd)} spent`
      : `${formatUsdCompact(item.spendUsd)}/${formatUsdWhole(spendTargetUsd)} spent · ${item.merchantCount}/${merchantTarget} merchants`;

  // Only on a paid row: the dollar figure above is the promise, this is what
  // was sent.
  const paidLine = item.stage === ReferralFriendStage.PAID ? formatPayoutToken(item) : null;

  // Why the progress reads lower than what the friend has spent, so the
  // referrer can tell them what still counts rather than guess.
  const ruleNotes: string[] = [];
  if (item.stage === ReferralFriendStage.SPENDING) {
    const belowMinimum = item.merchantsBelowMinimum ?? 0;
    if (belowMinimum > 0 && minMerchantSpendUsd) {
      ruleNotes.push(
        `${belowMinimum} ${belowMinimum === 1 ? 'merchant needs' : 'merchants need'} ${formatUsdWhole(
          minMerchantSpendUsd,
        )}+ to count`,
      );
    }
    if ((item.excludedSpendUsd ?? 0) >= 1) {
      ruleNotes.push(`${formatUsdCompact(item.excludedSpendUsd ?? 0)} doesn't count`);
    }
  }
  // Qualified, but the payout will be cancelled unless the friend makes one
  // more purchase — the one thing the referrer can still do something about.
  const activityNote =
    item.stage === ReferralFriendStage.REWARD_UNLOCKING && item.awaitingActivity
      ? activityMinPurchaseUsd
        ? `Needs one more ${formatUsdWhole(activityMinPurchaseUsd)}+ purchase to unlock`
        : 'Needs one more purchase to unlock'
      : null;

  // The friend was paid and the referrer was not: say so, rather than leave
  // a bare "Not eligible" next to a friend who clearly qualified.
  const withheldNote = item.referrerRewardWithheld ? REFERRER_REWARD_WITHHELD_NOTE : null;
  const delayedNote = isPayoutDelayed ? PAYOUT_DELAYED_NOTE : null;
  const offsetNote = debtOffsetNote(item);

  const detailChip = presentation.detail ? (
    <Chip tone={presentation.detail.tone}>{presentation.detail.label}</Chip>
  ) : null;

  return (
    // Animation only — no `className` here. NativeWind's JSX transform maps
    // className→style for React Native's own components; Reanimated's
    // Animated.View is a createAnimatedComponent wrapper, so className is
    // accepted as an unknown prop and silently dropped. Layout therefore lives
    // on the plain View below.
    <Animated.View
      // Rows cascade in rather than all appearing at once — same easing family
      // as the hero avatars so the screen reads as one motion system.
      entering={FadeIn.delay(Math.min(index, 8) * 60).duration(320)}
    >
      <View
        // Three columns: numbering, details, status. `items-center` matches the
        // design, which centres the status pill against the row rather than
        // aligning it to the name: the pill sits at y=38.5 with height 24 in a
        // 100px row, so its centre lands on the row's centre.
        //
        // The divider is driven off `index` rather than a `first:` variant.
        // NativeWind only maps hover/active/focus/disabled/empty pseudo-classes;
        // anything else — `:first-child` included — is discarded when the
        // stylesheet is converted for native, so `first:border-t-0` was silently
        // dead. An explicit index check works on both native and web.
        //
        // Padding matches the design's row box (16px sides, 12px ends → 100px
        // tall), and the divider is full-bleed because the card itself carries no
        // horizontal padding.
        className={cn(
          'flex-row items-center justify-between gap-2 px-4 py-3',
          index > 0 && 'border-t border-white/[0.06]',
        )}
      >
        <View className="flex-1 flex-row items-start gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-[18px] bg-[#2c2c2c]">
            <Text className="text-xs font-medium leading-4 text-white/70">
              {(index + 1).toString().padStart(2, '0')}
            </Text>
          </View>

          <View className="flex-1 gap-[3px]">
            <Text className="text-sm font-medium leading-[18px] text-white" numberOfLines={1}>
              {item.username || 'Invited friend'}
            </Text>
            <Text className="text-xs leading-[14px] text-white/50">
              {formatJoined(item.signupAt)}
            </Text>
            <Text className="text-xs leading-[14px] text-white/50">{spentLine}</Text>
            {ruleNotes.length > 0 ? (
              <Text className="text-xs leading-[14px] text-white/40">{ruleNotes.join(' · ')}</Text>
            ) : null}
            {activityNote ? (
              <Text className="text-xs leading-[14px] text-rewards">{activityNote}</Text>
            ) : null}
            {withheldNote ? (
              <Text className="text-xs leading-[14px] text-white/40">{withheldNote}</Text>
            ) : null}
            {delayedNote ? (
              <Text className="text-xs leading-[14px] text-white/40">{delayedNote}</Text>
            ) : null}
            {paidLine ? (
              <Text className="text-xs leading-[14px] text-white/50">Paid {paidLine}</Text>
            ) : null}
            {offsetNote ? (
              <Text className="text-xs leading-[14px] text-white/40">{offsetNote}</Text>
            ) : null}

            {presentation.showProgress ? (
              <SpendProgress
                ratio={spendTargetUsd > 0 ? item.spendUsd / spendTargetUsd : 0}
                tone="progress"
              />
            ) : null}

            {/* Bottom row of the details column — the wrapping flex-row keeps the
              pill hugging its label instead of stretching to the column width. */}
            {detailChip ? (
              <View className="flex-row items-start">
                {isPaidWithProof ? (
                  // Tapping the unlocked reward opens the on-chain payout, so
                  // "you were paid" is verifiable rather than just asserted.
                  <Pressable
                    onPress={handleOpenPayout}
                    accessibilityRole="link"
                    accessibilityLabel={`View the ${formatUsdWhole(
                      item.rewardUsd,
                    )} referral payout on the block explorer`}
                    className="flex-row items-center gap-1 web:transition-opacity web:hover:opacity-80"
                  >
                    {detailChip}
                    <ExternalLink size={12} color={REFERRAL_SUCCESS_COLOR} />
                  </Pressable>
                ) : (
                  detailChip
                )}
              </View>
            ) : null}
          </View>
        </View>

        {/* Third column — the lifecycle status, vertically centred. */}
        <Chip tone={presentation.lifecycle.tone} className="shrink-0">
          {presentation.lifecycle.label}
        </Chip>
      </View>
    </Animated.View>
  );
}
