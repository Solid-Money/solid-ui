import { type ReactNode } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { EUR_VAULT } from '@/constants/vaults';
import { type PurchaseLimitNotice, purchaseLimitSentence } from '@/lib/cashbackPurchaseLimit';
import { cn, formatNumber } from '@/lib/utils';

import CashbackBandsProgress from './CashbackBandsProgress';
import RewardsDiamondIcon from './RewardsDiamondIcon';

import type { CashbackDetailsData } from './CashbackDetailsSheet.types';
import type { CashbackBandsSummary } from '@/lib/cashbackBands';

interface CashbackDetailsContentProps extends CashbackDetailsData {
  onGetMoreCashback: () => void;
  onClose?: () => void;
  animationSession: number;
  /**
   * Bottom-sheet presentation: adds the top padding that clears the sheet's drag
   * handle. False inside a modal, which brings its own padding.
   */
  isSheet?: boolean;
}

const CashbackBandsContent = ({
  bands,
  monthlyCashbackLabel,
  allTimeCashbackLabel,
  lifetimeCashbackIsPartial,
  purchaseLimit,
  onGetMoreCashback,
  onClose,
  animationSession,
  isSheet,
}: {
  bands: CashbackBandsSummary;
  monthlyCashbackLabel?: string;
  allTimeCashbackLabel: string;
  lifetimeCashbackIsPartial?: boolean;
  purchaseLimit?: PurchaseLimitNotice;
  onGetMoreCashback: () => void;
  onClose?: () => void;
  animationSession: number;
  isSheet: boolean;
}) => (
  <View className={cn('items-center gap-4', isSheet && 'px-[35px] pt-10')}>
    <RewardsDiamondIcon key={animationSession} variant="cashback-bands" />

    <Text
      className="text-center font-semibold text-white"
      style={{
        fontFamily: 'MonaSans_600SemiBold',
        fontSize: 30,
        lineHeight: 42,
        fontWeight: 'normal',
      }}
    >
      Cashback
    </Text>
    <Text
      className="w-full text-center text-white/70"
      style={{ fontFamily: 'MonaSans_400Regular', fontSize: 16, lineHeight: 23 }}
    >
      Earn cashback on eligible card spend. It never stops, the rate depends on how much you spent
      this month.
    </Text>

    <View className="w-full gap-2.5">
      <View className="flex-row items-center justify-between gap-2 rounded-twice bg-[#2B2B2B] px-5 py-[18px]">
        <Text
          className="flex-shrink text-white/70"
          style={{ fontFamily: 'MonaSans_400Regular', fontSize: 16, lineHeight: 20 }}
        >
          Earned this month
        </Text>
        <Text
          className="max-w-[55%] text-right font-semibold text-white"
          style={{
            fontFamily: 'MonaSans_600SemiBold',
            fontSize: 24,
            lineHeight: 30,
            fontWeight: 'normal',
          }}
        >
          {monthlyCashbackLabel ?? '—'}
        </Text>
      </View>
      <CashbackBandsProgress bands={bands} />
      {/* The rewards card's headline, so the sheet it opens shows it too. */}
      <View className="gap-0.5 rounded-twice bg-[#2B2B2B] px-5 py-[18px]">
        <View className="flex-row items-center justify-between gap-2">
          <Text
            className="flex-shrink text-white/70"
            style={{ fontFamily: 'MonaSans_400Regular', fontSize: 16, lineHeight: 20 }}
          >
            Lifetime cashback
          </Text>
          <Text
            className="max-w-[55%] text-right font-semibold text-white"
            style={{
              fontFamily: 'MonaSans_600SemiBold',
              fontSize: 18,
              lineHeight: 24,
              fontWeight: 'normal',
            }}
          >
            {allTimeCashbackLabel}
          </Text>
        </View>
        {lifetimeCashbackIsPartial ? (
          <Text className="text-xs text-white/50">Some recent cashback may not show here yet.</Text>
        ) : null}
      </View>
    </View>

    {purchaseLimit ? (
      <Text
        className="w-full text-center text-white/70"
        style={{ fontFamily: 'MonaSans_400Regular', fontSize: 14, lineHeight: 20 }}
      >
        {purchaseLimitSentence(purchaseLimit)}
      </Text>
    ) : null}

    <Text
      className="w-full text-center text-white/50"
      style={{ fontFamily: 'MonaSans_400Regular', fontSize: 14, lineHeight: 20 }}
    >
      Subscriptions, rides and airlines have their own rates.{' '}
      <Text
        accessibilityRole="link"
        className="text-white/50"
        style={{
          fontFamily: 'MonaSans_400Regular',
          fontSize: 14,
          lineHeight: 20,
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
      className="native:h-[49px] h-[49px] w-full transition-all active:scale-95 active:opacity-80"
    >
      <Text
        className="text-black"
        style={{ fontFamily: 'MonaSans_600SemiBold', lineHeight: 23, fontWeight: 'normal' }}
      >
        Get more cashback
      </Text>
    </Button>
    {onClose ? (
      <Button
        variant="outline"
        accessibilityRole="button"
        onPress={onClose}
        className="h-[49px] w-full rounded-[30px] border-0 bg-white/[0.08] py-0 transition-all active:scale-95 active:opacity-80"
      >
        <Text
          className="font-semibold text-white"
          style={{
            fontFamily: 'MonaSans_600SemiBold',
            fontSize: 16,
            lineHeight: 23,
            fontWeight: 'normal',
          }}
        >
          Close
        </Text>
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
  lifetimeCashbackIsPartial,
  bands,
  purchaseLimit,
  onGetMoreCashback,
  onClose,
  animationSession,
  isSheet = true,
}: CashbackDetailsContentProps) =>
  bands ? (
    <CashbackBandsContent
      bands={bands}
      monthlyCashbackLabel={monthlyCashbackLabel}
      allTimeCashbackLabel={allTimeCashbackLabel}
      lifetimeCashbackIsPartial={lifetimeCashbackIsPartial}
      purchaseLimit={purchaseLimit}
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
        {purchaseLimit ? (
          <View className="gap-0.5 px-[19px] py-3">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-medium text-white/70">Your cashback rate</Text>
              <Text className="text-lg font-bold text-[#94F27F]">
                {formatNumber(cashbackRate || 0, 0, 2)}%
              </Text>
            </View>
            <Text className="text-xs text-white/50">{purchaseLimitSentence(purchaseLimit)}</Text>
          </View>
        ) : (
          <StatRow label="Your cashback rate">
            <Text className="text-lg font-bold text-[#94F27F]">
              {formatNumber(cashbackRate || 0, 0, 2)}%
            </Text>
          </StatRow>
        )}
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
        {lifetimeCashbackIsPartial ? (
          // The app's own lower bound, not the backend's complete total (an
          // older backend, or one that couldn't read it): said so, rather than
          // passed off as the whole lifetime.
          <View className="gap-0.5 px-[19px] py-3">
            <View className="flex-row items-center gap-x-2">
              <Text className="flex-1 text-base font-medium text-white/70">Lifetime cashback</Text>
              <Text className="max-w-[55%] text-right text-lg font-medium text-white">
                {allTimeCashbackLabel}
              </Text>
            </View>
            <Text className="text-xs text-white/50">
              Some recent cashback may not show here yet.
            </Text>
          </View>
        ) : (
          <StatRow label="Lifetime cashback">
            <Text className="max-w-[55%] text-right text-lg font-medium text-white">
              {allTimeCashbackLabel}
            </Text>
          </StatRow>
        )}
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
