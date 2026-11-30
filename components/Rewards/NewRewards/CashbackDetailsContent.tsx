import { type ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { EUR_VAULT } from '@/constants/vaults';
import { CASHBACK_EARNED_COLOR } from '@/lib/cashbackProgress';
import { cn, formatNumber } from '@/lib/utils';

import RewardsDiamondIcon from './RewardsDiamondIcon';

import type { CashbackDetailsData } from './CashbackDetailsSheet.types';
import type { CashbackBandsSummary } from '@/lib/cashbackBands';

interface CashbackDetailsContentProps extends CashbackDetailsData {
  onGetMoreCashback: () => void;
  /** Closes the sheet. The bands layout ends on a Close button (Figma 31658:18166). */
  onClose?: () => void;
  animationSession: number;
  /**
   * Bottom-sheet presentation: adds the top padding that clears the sheet's drag
   * handle. False inside a modal, which brings its own padding.
   */
  isSheet?: boolean;
}

/** The band rail's bar colours: the band being earned in, one already done, one still ahead. */
const RAIL_CURRENT = CASHBACK_EARNED_COLOR;
const RAIL_DONE = 'rgba(148,242,127,0.35)';
const RAIL_AHEAD = 'rgba(255,255,255,0.14)';

/**
 * One band of the sheet's rail: a 6pt bar down the left of its copy.
 *
 * Bars run 4pt past their row into the 16pt gap, leaving the 8pt break the
 * design draws between them, with the "you are here" marker in it once the
 * month is past the first band.
 */
const BandRow = ({
  color,
  edge,
  marker,
  children,
}: {
  color: string;
  /** Which end of the bar reaches into the gap between the two rows. */
  edge: 'bottom' | 'top';
  marker?: { color: string; top: number };
  children: ReactNode;
}) => (
  <View className="flex-row gap-[14px]">
    <View className="w-4 self-stretch" style={{ overflow: 'visible' }}>
      <View
        style={{
          position: 'absolute',
          left: 5,
          width: 6,
          borderRadius: 3,
          backgroundColor: color,
          top: edge === 'top' ? -4 : 0,
          bottom: edge === 'bottom' ? -4 : 0,
        }}
      />
      {marker ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: marker.top,
            width: 16,
            height: 4,
            borderRadius: 2,
            backgroundColor: marker.color,
          }}
        />
      ) : null}
    </View>
    <View className="flex-1 gap-0.5">{children}</View>
  </View>
);

const bandTitle = (active: boolean) => ({
  fontFamily: 'MonaSans_500Medium',
  fontSize: active ? 18 : 16,
  lineHeight: active ? 22 : 20,
  color: active ? '#FFFFFF' : 'rgba(255,255,255,0.5)',
});
const bandNote = (active: boolean) => ({
  fontFamily: 'MonaSans_400Regular',
  fontSize: 14,
  lineHeight: 18,
  color: active ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.4)',
});

/**
 * The month's two bands (Figma 31658:18147 inside the first band, 31658:18444
 * after it): the full rate on the first part of the month's spend, the base
 * rate on the rest, which one the month is in, and when it starts again.
 */
const CashbackBandsTable = ({ bands }: { bands: CashbackBandsSummary }) => {
  const inside = bands.state === 'inside';

  return (
    <View className="w-full overflow-hidden rounded-twice border border-white/[0.12]">
      <View className="gap-4 p-5">
        <BandRow
          color={inside ? RAIL_CURRENT : RAIL_DONE}
          edge="bottom"
          marker={inside ? { color: RAIL_CURRENT, top: 0 } : undefined}
        >
          <Text style={bandTitle(inside)}>
            {`${bands.fullRateLabel} on first ${bands.limitLabel}`}
          </Text>
          <Text style={bandNote(inside)}>
            {inside ? `${bands.fullRateSpentLabel} spent` : 'Done for this month'}
          </Text>
        </BandRow>
        <BandRow
          color={inside ? RAIL_AHEAD : RAIL_CURRENT}
          edge="top"
          marker={inside ? undefined : { color: '#FFFFFF', top: -10 }}
        >
          <Text style={bandTitle(!inside)}>{`${bands.baseRateLabel} on the rest`}</Text>
          {inside ? null : (
            <Text style={bandNote(true)}>{`${bands.baseRateSpentLabel} spent`}</Text>
          )}
        </BandRow>
      </View>
      {bands.resetsLabel ? (
        <>
          <View className="h-px bg-white/10" />
          <Text
            className="py-[14px] text-center text-white/70"
            style={{ fontFamily: 'MonaSans_400Regular', fontSize: 14, lineHeight: 18 }}
          >
            {`Resets ${bands.resetsLabel}`}
          </Text>
        </>
      ) : null}
    </View>
  );
};

/**
 * The sheet for a user on cashback bands (Figma 31658:18140): no rate, cap or
 * totals table — the bands say what the month earns, and there is no cap.
 */
const CashbackBandsContent = ({
  bands,
  onGetMoreCashback,
  onClose,
  animationSession,
  isSheet,
}: {
  bands: CashbackBandsSummary;
  onGetMoreCashback: () => void;
  onClose?: () => void;
  animationSession: number;
  isSheet: boolean;
}) => (
  <View className={cn('items-center gap-4', isSheet && 'px-[34px] pt-[46px]')}>
    <RewardsDiamondIcon key={animationSession} loop />

    <Text
      className="text-center text-[30px] text-white"
      style={{ fontFamily: 'MonaSans_600SemiBold', lineHeight: 36 }}
    >
      Cashback
    </Text>
    <Text
      className="w-full text-center text-white/70"
      style={{ fontFamily: 'MonaSans_400Regular', fontSize: 16, lineHeight: 20 }}
    >
      Earn cashback on eligible card spend. It never stops, the rate depends on how much you spent
      this month.
    </Text>

    <CashbackBandsTable bands={bands} />

    <Text
      className="w-full text-center text-white/50"
      style={{ fontFamily: 'MonaSans_400Regular', fontSize: 14, lineHeight: 18 }}
    >
      Subscriptions, rides and airlines have their own rates.{' '}
      <Text
        accessibilityRole="link"
        className="text-white/50"
        style={{
          fontFamily: 'MonaSans_400Regular',
          fontSize: 14,
          lineHeight: 18,
          textDecorationLine: 'underline',
        }}
        onPress={onGetMoreCashback}
      >
        See full details
      </Text>
    </Text>

    <Button
      variant="brand"
      accessibilityRole="button"
      onPress={onGetMoreCashback}
      className="w-full transition-all active:scale-95 active:opacity-80"
    >
      <Text className="text-black">Get more cashback</Text>
    </Button>
    {onClose ? (
      <Button
        variant="outline"
        accessibilityRole="button"
        onPress={onClose}
        className="w-full rounded-full border-0 bg-white/[0.08] transition-all active:scale-95 active:opacity-80"
      >
        <Text className="text-white">Close</Text>
      </Button>
    ) : null}
  </View>
);

/** One "label — value" row of the stats block. */
const StatRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <View className="min-h-[58px] flex-row items-center justify-between px-[19px] py-3">
    <Text className="text-base font-medium text-white/70">{label}</Text>
    {children}
  </View>
);

const Divider = () => <View className="h-px bg-white/10" />;

const CashbackDetailsContent = ({
  cashbackRate,
  currency,
  monthlyCashbackLabel,
  monthlyCapLabel,
  tierMonthlyCapLabel,
  allTimeCashbackLabel,
  bands,
  onGetMoreCashback,
  onClose,
  animationSession,
  isSheet = true,
}: CashbackDetailsContentProps) =>
  bands ? (
    <CashbackBandsContent
      bands={bands}
      onGetMoreCashback={onGetMoreCashback}
      onClose={onClose}
      animationSession={animationSession}
      isSheet={isSheet}
    />
  ) : (
    <View className={cn('items-center', isSheet && 'px-[34px] pt-[46px]')}>
      <RewardsDiamondIcon key={animationSession} />

      <Text
        className="mt-[31px] text-center text-[30px] text-white"
        style={{ fontFamily: 'MonaSans_600SemiBold', lineHeight: 36 }}
      >
        Cashback
      </Text>
      <Text
        className="mt-[7px] w-[284px] text-center text-base text-white/70"
        style={{ fontFamily: 'MonaSans_400Regular', lineHeight: 18 }}
      >
        {currency === 'EUR'
          ? 'Earn euros back on eligible card spend, up to your monthly limit'
          : 'Earn USDC back on eligible card spend, up to your monthly limit'}
      </Text>

      <View className="mt-9 w-full overflow-hidden rounded-twice bg-[#2B2B2B]">
        <StatRow label="Your cashback rate">
          <Text className="text-lg font-bold text-[#94F27F]">
            {formatNumber(cashbackRate || 0, 0, 2)}%
          </Text>
        </StatRow>
        <Divider />
        <View className="gap-0.5 px-[19px] py-3">
          <View className="flex-row items-center gap-x-2">
            <Text className="flex-1 text-base font-medium text-white/70">
              Cashback earned this month
            </Text>
            <Text className="max-w-[55%] text-right text-lg font-medium text-[#94F27F]">
              {monthlyCashbackLabel ?? '—'}
            </Text>
          </View>
          <Text className="text-xs text-white/50">Total includes pending cashback.</Text>
        </View>
        <Divider />
        {/* The month's cap sits above the tier's only when purchases were made
          under a bigger one — a trial that has since ended — and those keep
          it. Saying so is what stops "$100" next to a Core rate reading as a
          mistake, and new purchases count toward the tier's own cap. */}
        {tierMonthlyCapLabel ? (
          <View className="gap-0.5 px-[19px] py-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-medium text-white/70">Monthly cap</Text>
              <Text className="text-lg font-medium text-white">{monthlyCapLabel}</Text>
            </View>
            <Text className="text-xs text-white/50">
              Purchases made on a higher tier earlier this month keep its cap. New purchases count
              toward your current {tierMonthlyCapLabel} cap.
            </Text>
          </View>
        ) : (
          <StatRow label="Monthly cap">
            <Text className="text-lg font-medium text-white">{monthlyCapLabel}</Text>
          </StatRow>
        )}
        <Divider />
        <StatRow label="All time cashback">
          <Text className="max-w-[55%] text-right text-lg font-medium text-white">
            {allTimeCashbackLabel}
          </Text>
        </StatRow>
      </View>

      <Text
        className="mt-7 w-full text-base text-white/70"
        style={{ fontFamily: 'MonaSans_400Regular', lineHeight: 18 }}
      >
        Cashback is credited 14 days after the transaction settles and paid straight into your{' '}
        {currency === 'EUR' ? EUR_VAULT.vaultName : 'Savings'}{' '}
        <Text
          className="text-white/70"
          style={{
            fontFamily: 'SolidLink_700Bold',
            lineHeight: 18,
            textDecorationLine: 'underline',
          }}
          onPress={onGetMoreCashback}
        >
          Learn more
        </Text>
      </Text>

      <Button
        variant="brand"
        accessibilityRole="button"
        onPress={onGetMoreCashback}
        className="mt-[35px] w-full transition-all active:scale-95 active:opacity-80"
      >
        <Text className="text-black">Get more cashback</Text>
      </Button>
    </View>
  );

export default CashbackDetailsContent;
