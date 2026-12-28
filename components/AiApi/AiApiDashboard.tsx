import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import {
  ArrowLeftRight,
  CirclePause,
  Cpu,
  CreditCard,
  Gauge,
  Info,
  KeyRound,
  Percent,
  Plus,
  Tag,
  Terminal,
  Wallet,
} from 'lucide-react-native';

import { DailyBars } from '@/components/Insights/SpendingBars';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useAllowAiApiCharges, useRetryAiApiBilling } from '@/hooks/useAiApi';
import { track } from '@/lib/analytics';
import { showErrorToast } from '@/lib/errors';
import { cn } from '@/lib/utils';

import {
  formatAiApiBalance,
  formatAiApiBillingFunds,
  formatAiApiCashback,
  formatAiApiLastUsed,
  formatAiApiLimit,
  formatAiApiMonth,
  formatAiApiNotCounted,
  formatAiApiPaidFrom,
  formatAiApiRate,
  formatAiApiShortDate,
  formatAiApiTokens,
  formatAiApiUsd,
} from './aiApiFormat';
import {
  canBuyCredits,
  creditsNeeded,
  offersCard,
  paysByCard,
  remainingDiscountedSpend,
} from './aiApiPage';
import {
  AI_API_AMBER,
  AI_API_BRAND,
  AI_API_ICON_STROKE,
  AiApiBanner,
  AiApiChip,
  AiApiDivider,
  AiApiGroup,
  AiApiProgress,
  AiApiRow,
} from './AiApiPrimitives';

import type { AiApiKeySheetView } from './AiApiKeySheet';
import type { AiApiKey, AiApiOverview } from '@/lib/types/ai-api';

const ICON = { size: 20, color: 'white', strokeWidth: AI_API_ICON_STROKE } as const;
const BANNER_ICON = { size: 20, color: AI_API_AMBER, strokeWidth: AI_API_ICON_STROKE } as const;

/** Days in the month a `2026-10` key names. */
const daysInMonth = (monthKey: string): number => {
  const [year, month] = monthKey.split('-').map(Number);
  return year && month ? new Date(Date.UTC(year, month, 0)).getUTCDate() : 31;
};

const keyChip = (key: AiApiKey) => {
  if (key.status === 'limit_reached') return <AiApiChip label="Limit reached" tone="warning" />;
  if (key.status === 'paused') return <AiApiChip label="Paused" tone="warning" />;
  if (key.status === 'disabled') return <AiApiChip label="Disabled" tone="warning" />;
  return null;
};

const keySubtitle = (key: AiApiKey) => {
  const masked = `…${key.last4}`;
  if (key.status === 'limit_reached') {
    return `${masked} · ${formatAiApiUsd(key.spentThisMonthUsd)} of ${formatAiApiLimit(
      key.monthlyLimitUsd,
    )}`;
  }
  return key.lastUsedAt
    ? `${masked} · Used ${formatAiApiLastUsed(key.lastUsedAt)}`
    : `${masked} · Not used yet`;
};

const SectionHeading = ({ title, action }: { title: string; action?: ReactNode }) => (
  <View className="flex-row items-center justify-between">
    <Text className="text-[16px] font-semibold text-white">{title}</Text>
    {action}
  </View>
);

/** A section heading's action: "New key", "Add funds". */
const HeadingAction = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    hitSlop={8}
    className="flex-row items-center gap-1.5 rounded-full bg-card px-3 py-[7px] active:opacity-70 web:hover:bg-[#262626]"
  >
    <Plus size={14} color="white" strokeWidth={AI_API_ICON_STROKE} />
    <Text className="text-[13px] font-medium text-white">{label}</Text>
  </Pressable>
);

/**
 * The one notice the dashboard leads with, most serious first: every key
 * stopped (and why), then charges that will fail, then one key at its limit.
 */
const StatusBanner = ({
  overview,
  onAddFunds,
  onBuyCredits,
  onRaiseLimit,
}: {
  overview: AiApiOverview;
  onAddFunds: () => void;
  onBuyCredits: () => void;
  onRaiseLimit: (key: AiApiKey) => void;
}) => {
  const { allow, isAllowing } = useAllowAiApiCharges();
  const retry = useRetryAiApiBilling();
  const { account, billing, keys } = overview;
  // None of the Wallet's notices concern someone who pays with credits.
  const byCard = paysByCard(billing);

  const allowCharges = async () => {
    if (!billing.moduleAddress) return;
    try {
      await allow({
        requiredMandateUsd: billing.requiredMandateUsd,
        moduleAddress: billing.moduleAddress,
        periodSeconds: billing.periodSeconds,
        chainId: billing.chainId,
      });
    } catch (error) {
      void showErrorToast(error, { action: 'ai_api_billing', title: 'Couldn’t allow charges' });
    }
  };

  const startAgain = () =>
    retry.mutate(undefined, {
      onError: error =>
        void showErrorToast(error, {
          action: 'ai_api_billing',
          title: 'Couldn’t start your agents',
        }),
    });

  if (!byCard && account.paused && account.pausedReason === 'wallet_empty') {
    // Once the Wallet covers what is owed, the button settles it now rather
    // than leaving the agents stopped until the next attempt.
    const covered =
      billing.walletBalanceUsd !== null &&
      billing.openChargeUsd > 0 &&
      billing.walletBalanceUsd >= billing.openChargeUsd;
    return (
      <AiApiBanner
        icon={<CirclePause {...BANNER_ICON} />}
        title="Your agents are paused"
        body={
          covered
            ? 'Your Wallet has enough again. Start your agents to settle the waiting charge.'
            : `Your Wallet doesn’t have enough ${formatAiApiBillingFunds(
                billing.billingTokens,
              )} on Base. ${formatAiApiNotCounted(
                billing.billingTokens,
              )} Add funds and they start again right away.`
        }
        actionLabel={covered ? 'Start again' : 'Add funds'}
        isLoading={retry.isPending}
        onAction={() => {
          if (covered) return startAgain();
          track(TRACKING_EVENTS.AI_API_ADD_FUNDS_PRESSED, { source: 'banner' });
          onAddFunds();
        }}
      />
    );
  }

  if (account.paused && account.pausedReason === 'admin') {
    return (
      <AiApiBanner
        icon={<CirclePause {...BANNER_ICON} />}
        title="Your agents are paused"
        body="Our team paused your keys. Contact support to find out more."
      />
    );
  }

  if (paysByCard(billing) && billing.credits.shortfallUsd > 0) {
    const { balanceUsd, shortfallUsd } = billing.credits;
    const canBuy = canBuyCredits(billing);
    return (
      <AiApiBanner
        icon={<CirclePause {...BANNER_ICON} />}
        title="Your agents are paused"
        body={`You have ${formatAiApiBalance(balanceUsd)} of credits left. ${
          canBuy
            ? `Add at least ${formatAiApiUsd(shortfallUsd)} and they start again right away.`
            : `They need at least ${formatAiApiUsd(shortfallUsd)} more to start again.`
        }`}
        actionLabel={canBuy ? 'Buy credits' : undefined}
        onAction={onBuyCredits}
      />
    );
  }

  if (
    !byCard &&
    (account.paused || billing.needsMandate) &&
    keys.length > 0 &&
    billing.moduleAddress
  ) {
    return (
      <AiApiBanner
        icon={<CirclePause {...BANNER_ICON} />}
        title={account.paused ? 'Your agents are paused' : 'Allow charges for your keys'}
        body={`Your keys can spend up to ${formatAiApiLimit(
          billing.requiredMandateUsd,
        )} together. Allow that from your Wallet so usage can be paid.`}
        actionLabel="Allow charges"
        isLoading={isAllowing}
        onAction={allowCharges}
      />
    );
  }

  // Not a pause: requests are refused while the Wallet can't pay for what is
  // already used, and start again on their own once funds arrive.
  if (!byCard && billing.walletShort) {
    // Just bought, perhaps, and not enough to take over from the Wallet.
    const credits = billing.credits?.balanceUsd ?? 0;
    const needed = creditsNeeded(billing, overview.walletMinimumUsd);
    const creditsHint =
      credits > 0 && needed > 0
        ? ` Your ${formatAiApiBalance(credits)} of credits needs ${formatAiApiUsd(needed)} more to run them instead.`
        : '';
    return (
      <AiApiBanner
        icon={<CirclePause {...BANNER_ICON} />}
        title="Your agents are paused"
        body={`Your Wallet doesn’t have enough ${formatAiApiBillingFunds(
          billing.billingTokens,
        )} on Base to pay for what they use. ${formatAiApiNotCounted(
          billing.billingTokens,
        )} Add funds and they start again within a minute.${creditsHint}`}
        actionLabel="Add funds"
        onAction={() => {
          track(TRACKING_EVENTS.AI_API_ADD_FUNDS_PRESSED, { source: 'banner' });
          onAddFunds();
        }}
      />
    );
  }

  const stopped = keys.find(key => key.status === 'limit_reached');
  if (stopped) {
    return (
      <AiApiBanner
        icon={<Gauge {...BANNER_ICON} />}
        title={`${stopped.name} reached its ${formatAiApiLimit(stopped.monthlyLimitUsd)} limit`}
        body={`It starts again on ${formatAiApiShortDate(
          overview.month.resetsAt,
        )}. Raise the limit to keep it running now.${
          keys.length > 1 ? ' Your other keys still work.' : ''
        }`}
        actionLabel="Raise limit"
        onAction={() => onRaiseLimit(stopped)}
      />
    );
  }

  return null;
};

/** Figma "6 · AI agents — dashboard", with the paused and limit states (10, 11) on top. */
const CashbackProgress = ({
  overview,
  onUpgrade,
}: {
  overview: AiApiOverview;
  onUpgrade?: () => void;
}) => {
  const { month, cashbackRate: rate, cashbackTier: tier, cashbackMonthlyCapUsd: cap } = overview;
  const remaining = remainingDiscountedSpend(overview);
  const ultra = overview.cashbackTiers?.find(item => item.tier.toLowerCase() === 'ultra');
  if (remaining === null) return null;
  return (
    <View className="gap-3.5 rounded-twice bg-card p-5">
      <View className="flex-row items-center justify-between">
        <Text className="text-[16px] font-semibold text-white">
          {formatAiApiRate(rate) + ' cashback'}
        </Text>
        <Text className="rounded-full bg-white/[0.08] px-2.5 py-1 text-[12px] font-medium text-white">
          {tier}
        </Text>
      </View>
      <View className="flex-row items-baseline gap-2">
        <Text className="text-[30px] font-semibold text-brand">
          {formatAiApiUsd(month.cashbackUsd)}
        </Text>
        <Text className="text-[15px] text-white/60">of {formatAiApiLimit(cap)} back</Text>
      </View>
      <AiApiProgress progress={month.cashbackUsd / cap} />
      <Text className="text-[14px] leading-5 text-white/65">
        {remaining >= 0.01
          ? `Your next ${formatAiApiUsd(remaining)} of usage earns ${formatAiApiRate(rate)} back.`
          : 'You’ve reached your monthly cashback cap.'}{' '}
        Your cap resets on {formatAiApiShortDate(month.resetsAt)}.
      </Text>
      {onUpgrade && ultra && ultra.monthlyCapUsd > cap && tier.toLowerCase() !== 'ultra' ? (
        <Pressable accessibilityRole="button" onPress={onUpgrade}>
          <Text className="text-[14px] font-medium text-brand">
            Get up to {formatAiApiLimit(ultra.monthlyCapUsd)} back a month with Ultra →
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const AiApiDashboard = ({
  desktop = false,
  onUpgrade,
  overview,
  canCreateKey,
  onOpenKey,
  onNewKey,
  onOpenSetup,
  onOpenHowItWorks,
  onOpenModels,
  onAddFunds,
  onBuyCredits,
  onChangePayment,
  notice,
}: {
  overview: AiApiOverview;
  desktop?: boolean;
  onUpgrade?: () => void;
  /** False at the key limit, or while the AI API is switched off for new keys. */
  canCreateKey: boolean;
  onOpenKey: (key: AiApiKey, view?: AiApiKeySheetView) => void;
  onNewKey: () => void;
  onOpenSetup: () => void;
  onOpenHowItWorks: () => void;
  /** Every model the key can call, with its price. */
  onOpenModels: () => void;
  onAddFunds: () => void;
  onBuyCredits: () => void;
  onChangePayment: () => void;
  /**
   * Takes the status banner's place: while a payment is on its way, "you are
   * out of credits" would only invite paying twice.
   */
  notice?: ReactNode;
}) => {
  const { month, daily, keys, topModels, billing } = overview;
  const byCard = paysByCard(billing);
  const canChoose = offersCard(billing, overview.walletMinimumUsd);
  /** Credits bought and not in use: shown so they never seem lost. */
  const spareCredits = byCard ? 0 : (billing.credits?.balanceUsd ?? 0);
  const neededCredits = creditsNeeded(billing, overview.walletMinimumUsd);
  const totalDays = daysInMonth(month.key);
  const values = Array.from({ length: totalDays }, (_, index) => daily[index]?.spentUsd ?? 0);
  const monthStart = `${month.key}-01T00:00:00Z`;
  const shortMonth = formatAiApiShortDate(monthStart).split(' ')[0];

  return (
    <View className={cn('w-full gap-5', !desktop && 'px-4')}>
      {desktop ? (
        <View className="mb-2 flex-row items-center justify-between">
          <View className="gap-2">
            <Text
              accessibilityRole="header"
              className="text-[40px] font-semibold leading-[48px] tracking-[-0.8px] text-[#faf6f0]"
            >
              AI agents
            </Text>
            <Text className="text-[16px] text-white/60">
              {formatAiApiMonth(monthStart)} {month.key.slice(0, 4)} · {overview.cashbackTier} tier
            </Text>
          </View>
          <View className="flex-row gap-3">
            <Pressable
              accessibilityRole="button"
              onPress={onOpenSetup}
              className="h-[52px] justify-center rounded-full bg-white/[0.08] px-6"
            >
              <Text className="text-[16px] font-medium text-white">Setup guides</Text>
            </Pressable>
            {canCreateKey ? (
              <Pressable
                accessibilityRole="button"
                onPress={onNewKey}
                className="h-[52px] flex-row items-center gap-2 rounded-full bg-brand px-6"
              >
                <Plus size={18} color="black" />
                <Text className="text-[16px] font-semibold text-black">New key</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
      {notice ?? (
        <StatusBanner
          overview={overview}
          onAddFunds={onAddFunds}
          onBuyCredits={onBuyCredits}
          onRaiseLimit={key => onOpenKey(key, 'limit')}
        />
      )}

      <View className={cn('gap-5', desktop && 'lg:flex-row lg:items-start')}>
        <View className={cn('gap-5', desktop && 'lg:flex-1')}>
          <View
            className={cn(
              'items-center gap-1.5',
              desktop ? 'rounded-twice bg-card py-9' : 'pb-1 pt-2',
            )}
          >
            <Text className="text-[15px] text-white/60">Spent this month</Text>
            <Text className="text-[44px] font-semibold text-white">
              {formatAiApiUsd(month.spentUsd)}
            </Text>
            {byCard ? null : (
              <View className="flex-row items-center gap-1.5 rounded-full bg-brand/[0.12] px-3 py-1.5">
                <Percent size={14} color={AI_API_BRAND} strokeWidth={AI_API_ICON_STROKE} />
                <Text className="text-[14px] font-medium text-brand">
                  {formatAiApiCashback(month.cashbackUsd)} cashback
                </Text>
              </View>
            )}
          </View>

          <View className="gap-3 rounded-twice bg-card p-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-[14px] text-white/60">Daily spend</Text>
              <Text className="text-[14px] text-white/60">{formatAiApiMonth(monthStart)}</Text>
            </View>
            <DailyBars
              values={values}
              lastDayIndex={Math.max(0, daily.length - 1)}
              startLabel={`${shortMonth} 1`}
              midLabel={`${shortMonth} 15`}
              endLabel={`${shortMonth} ${totalDays}`}
            />
          </View>
        </View>
        <View className={cn('gap-5', desktop && 'lg:flex-1')}>
          {byCard ? null : <CashbackProgress overview={overview} onUpgrade={onUpgrade} />}
          {/* Always offered, not only once the Wallet runs short: topping up
          ahead keeps the agents from stopping at all. */}
          <View className="gap-3">
            <SectionHeading
              title="Billing"
              action={
                byCard ? (
                  canBuyCredits(billing) ? (
                    <HeadingAction label="Buy credits" onPress={onBuyCredits} />
                  ) : null
                ) : (
                  <HeadingAction
                    label="Add funds"
                    onPress={() => {
                      track(TRACKING_EVENTS.AI_API_ADD_FUNDS_PRESSED, { source: 'dashboard' });
                      onAddFunds();
                    }}
                  />
                )
              }
            />
            {byCard ? (
              <AiApiGroup>
                <AiApiRow
                  icon={<CreditCard {...ICON} />}
                  title="Card credits"
                  subtitle="Pays for your agents’ usage"
                  value={formatAiApiBalance(billing.credits.balanceUsd)}
                />
                <AiApiDivider />
                <AiApiRow
                  icon={<ArrowLeftRight {...ICON} />}
                  title="Payment method"
                  value="Card"
                  onPress={onChangePayment}
                />
              </AiApiGroup>
            ) : (
              <AiApiGroup>
                <AiApiRow
                  icon={<Wallet {...ICON} />}
                  title="Paid from"
                  onPress={desktop ? onAddFunds : undefined}
                  subtitle={
                    billing.billingTokens.length > 0
                      ? `${formatAiApiPaidFrom(billing.billingTokens)} on Base`
                      : undefined
                  }
                  value={
                    billing.walletBalanceUsd === null
                      ? 'Wallet'
                      : `Wallet · ${formatAiApiUsd(billing.walletBalanceUsd)}`
                  }
                />
                <AiApiDivider />
                <AiApiRow
                  icon={<Percent {...ICON} />}
                  title="Cashback this month"
                  subtitle={`${overview.cashbackTier} · ${formatAiApiRate(overview.cashbackRate)} back${
                    overview.cashbackMonthlyCapUsd > 0
                      ? `, up to ${formatAiApiLimit(overview.cashbackMonthlyCapUsd)} a month`
                      : ''
                  }`}
                  value={formatAiApiCashback(month.cashbackUsd)}
                />
                {spareCredits > 0 ? (
                  <>
                    <AiApiDivider />
                    <AiApiRow
                      icon={<CreditCard {...ICON} />}
                      title="Card credits"
                      subtitle={
                        neededCredits > 0
                          ? `Needs ${formatAiApiUsd(neededCredits)} more to run your agents`
                          : 'Not in use right now'
                      }
                      value={formatAiApiBalance(spareCredits)}
                    />
                  </>
                ) : null}
                {canChoose ? (
                  <>
                    <AiApiDivider />
                    <AiApiRow
                      icon={<ArrowLeftRight {...ICON} />}
                      title="Payment method"
                      value="USDC"
                      onPress={onChangePayment}
                    />
                  </>
                ) : null}
              </AiApiGroup>
            )}
          </View>

          <View className="gap-3">
            <SectionHeading
              title="API keys"
              action={canCreateKey ? <HeadingAction label="New key" onPress={onNewKey} /> : null}
            />
            <AiApiGroup>
              {keys.map((key, index) => {
                const chip = keyChip(key);
                return (
                  <View key={key.id}>
                    {index > 0 ? <AiApiDivider /> : null}
                    <AiApiRow
                      icon={<KeyRound {...ICON} />}
                      title={key.name}
                      subtitle={keySubtitle(key)}
                      trailing={chip}
                      value={
                        chip
                          ? undefined
                          : `${formatAiApiUsd(key.spentThisMonthUsd)} / ${formatAiApiLimit(
                              key.monthlyLimitUsd,
                            )}`
                      }
                      onPress={() => onOpenKey(key)}
                    />
                  </View>
                );
              })}
            </AiApiGroup>
          </View>
        </View>
        <View className={cn('gap-5', desktop && 'lg:flex-1')}>
          {topModels.length > 0 ? (
            <View className="gap-3">
              <SectionHeading title="Top models this month" />
              <AiApiGroup>
                {topModels.map((model, index) => (
                  <View key={model.model}>
                    {index > 0 ? <AiApiDivider /> : null}
                    <AiApiRow
                      icon={<Cpu {...ICON} />}
                      title={model.name}
                      subtitle={formatAiApiTokens(model.tokens)}
                      value={formatAiApiUsd(model.spentUsd)}
                    />
                  </View>
                ))}
              </AiApiGroup>
            </View>
          ) : null}

          <AiApiGroup>
            <AiApiRow icon={<Terminal {...ICON} />} title="Set up an agent" onPress={onOpenSetup} />
            <AiApiDivider />
            <AiApiRow icon={<Tag {...ICON} />} title="Models & prices" onPress={onOpenModels} />
            <AiApiDivider />
            <AiApiRow icon={<Info {...ICON} />} title="How it works" onPress={onOpenHowItWorks} />
          </AiApiGroup>

          <Text className="text-[12px] leading-[17px] text-white/45">
            {byCard
              ? 'Usage is taken from your credits as you go.'
              : `Usage is taken from your Wallet as you go, a few dollars at a time. Cashback is credited ${overview.cashbackSettlementDays} days after each charge.`}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default AiApiDashboard;
