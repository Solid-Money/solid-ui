import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';

import { BusinessPreorderLayout } from '@/components/BusinessPreorder/BusinessPreorderLayout';
import { BusinessPreorderMessage } from '@/components/BusinessPreorder/BusinessPreorderMessage';
import {
  Divider,
  Footnote,
  ListCard,
  PrimaryButton,
  SecondaryButton,
  SectionLabel,
  usd,
} from '@/components/BusinessPreorder/BusinessPreorderParts';
import { RadioSelectedIcon, RadioUnselectedIcon } from '@/components/Card/MainCurrency/icons';
import UsdcOnBaseFundModal from '@/components/DepositOption/UsdcOnBaseFundModal';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { myBusinessPreorderQueryKey, useMyBusinessPreorder } from '@/hooks/useBusinessPreorder';
import { useOnboardingFeePayment } from '@/hooks/useOnboardingFee';
import { track } from '@/lib/analytics';
import { type AssetPath, getAsset } from '@/lib/assets';
import { OnboardingFeeProduct } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';
import {
  assetBalanceUsd,
  type FeePaymentAsset,
  feeShortfallUsd,
  sizeFeeAmount,
} from '@/lib/utils/onboardingFee';
import { useUserStore } from '@/store/useUserStore';

import type { Address } from 'viem';

const PRODUCT = OnboardingFeeProduct.BUSINESS_PREORDER;

/** The token pictures the app already uses for these assets. */
const ASSET_ICONS: Partial<Record<string, AssetPath>> = {
  soUSD: 'images/sousd-4x.png',
  USDC: 'images/usdc-4x.png',
};

const balance = (asset: FeePaymentAsset) => `$${formatNumber(assetBalanceUsd(asset), 2, 2)}`;

/**
 * How much USDC the user still has to add, to the cent and rounded up. Counted
 * against USDC alone: one asset pays the whole fee, so soUSD short of it does
 * not shrink what USDC has to cover, and USDC is what "Add funds" brings in.
 * The whole fee while the USDC balance is unknown.
 */
const usdcShortfall = (feeUsd: number, assets: FeePaymentAsset[]) => {
  const usdc = assets.find(asset => asset.symbol === 'USDC');
  return usdc ? feeShortfallUsd(feeUsd, usdc) : feeUsd;
};

const SummaryRow = ({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'discount';
}) => (
  <View className="flex-row items-center justify-between gap-3">
    <Text className="flex-1 text-[15px] text-white/70">{label}</Text>
    <Text
      className={cn('text-[15px] font-medium text-white', tone === 'discount' && 'text-[#94F27F]')}
    >
      {value}
    </Text>
  </View>
);

/**
 * Paying the pre-order (Figma "2 · Pay"): from the user's own balance on Base,
 * through the same rail as the card and bank account setup fees. The transfer
 * is read back off the chain before it is credited, and a payment that was
 * sent but not yet credited is confirmed on the next press, never sent again.
 *
 * Short of the fee, "Add funds" opens the sheet that brings money in as USDC
 * on Base, from any network or from the user's own balance on another one; the
 * balances refresh while they are short, so what arrives can be paid with.
 */
export default function BusinessPreorderPayScreen() {
  const queryClient = useQueryClient();
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const { data, isLoading: isLoadingOffer } = useMyBusinessPreorder();
  const [chosen, setChosen] = useState<Address | undefined>();
  const [isFundOpen, setIsFundOpen] = useState(false);
  const available = Boolean(data?.offer.available);
  const {
    feeUsd,
    satisfied,
    payment,
    assets,
    insufficientFunds,
    pendingConfirmation,
    isLoading,
    phase,
    error,
    pay,
  } = useOnboardingFeePayment(PRODUCT, available, chosen);

  const busy = phase === 'paying' || phase === 'confirming';

  useEffect(() => {
    if (error) track(TRACKING_EVENTS.BUSINESS_PREORDER_PAY_FAILED, { error });
  }, [error]);

  // Paid: the screen hands over to the company form, so it shows nothing
  // else meanwhile (the refreshed pre-order would otherwise redirect first).
  if (isLoadingOffer || (available && isLoading) || phase === 'paid') {
    return (
      <BusinessPreorderLayout title="Pay the pre-order">
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#94F27F" />
        </View>
      </BusinessPreorderLayout>
    );
  }

  // Already paid, or nothing to pay here: the pre-order screen says which.
  if (!data || data.preorder || !available || satisfied) {
    return <Redirect href={path.BUSINESS_PREORDER} />;
  }

  if (feeUsd === undefined) {
    return (
      <BusinessPreorderMessage
        title="Pay the pre-order"
        heading="We couldn’t load the price"
        body="Please try again in a moment."
        actionLabel="Back"
        onAction={() => router.back()}
      />
    );
  }

  const { offer } = data;
  const regular = Math.max(offer.regularPriceUsd, feeUsd);
  const discount = regular - feeUsd;
  const selected = payment?.asset.tokenAddress;
  const shortfallUsd = usdcShortfall(feeUsd, assets);

  const handleAddFunds = () => {
    track(TRACKING_EVENTS.BUSINESS_PREORDER_ADD_FUNDS_PRESSED, {
      price_usd: feeUsd,
      shortfall_usd: shortfallUsd,
    });
    setIsFundOpen(true);
  };

  const handlePay = async () => {
    track(TRACKING_EVENTS.BUSINESS_PREORDER_PAY_PRESSED, {
      price_usd: feeUsd,
      pay_with: payment?.asset.symbol,
    });
    const paid = await pay();
    if (!paid) return;
    // Amplitude gets this from the server, which sends it as the payment is
    // credited; Firebase and GTM still get it from here.
    track(
      TRACKING_EVENTS.BUSINESS_PREORDER_PAID,
      {
        price_usd: feeUsd,
        pay_with: payment?.asset.symbol,
      },
      { amplitude: false },
    );
    // The pre-order is created as the payment is credited.
    await queryClient.invalidateQueries({ queryKey: myBusinessPreorderQueryKey(userId) });
    router.replace(path.BUSINESS_PREORDER_COMPANY);
  };

  return (
    <BusinessPreorderLayout
      title="Pay the pre-order"
      onBack={busy ? () => undefined : undefined}
      footer={
        <>
          {/* A payment sent but not credited is confirmed, never sent again, so
              confirming stays possible once that payment has spent the balance. */}
          <PrimaryButton
            label={pendingConfirmation ? 'Confirm payment' : `Pay ${usd(feeUsd)}`}
            onPress={handlePay}
            loading={busy}
            disabled={!pendingConfirmation && (insufficientFunds || !payment)}
          />
          {insufficientFunds ? (
            <SecondaryButton label="Add funds" onPress={handleAddFunds} />
          ) : null}
          {error ? (
            <Footnote tone="error">{error}</Footnote>
          ) : insufficientFunds ? (
            <Footnote>
              Add at least {usd(shortfallUsd)} in USDC to pay. Your balance updates as it arrives.
            </Footnote>
          ) : phase === 'confirming' ? (
            <Footnote>Confirming your payment…</Footnote>
          ) : pendingConfirmation ? (
            <Footnote>Your payment was sent. Confirm it to finish.</Footnote>
          ) : null}
        </>
      }
    >
      <View className="gap-3">
        <SectionLabel>Pay from</SectionLabel>
        <ListCard>
          {assets.length === 0 ? (
            <View className="px-4 py-3.5">
              <Text className="text-[15px] text-white/60">
                We couldn’t load your balances. Try again in a moment.
              </Text>
            </View>
          ) : (
            assets.map((asset, index) => {
              const covers = asset.balance >= sizeFeeAmount(feeUsd, asset);
              const isSelected = asset.tokenAddress === selected;
              const icon = ASSET_ICONS[asset.symbol];
              return (
                <View key={asset.tokenAddress}>
                  {index > 0 ? <Divider /> : null}
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSelected, disabled: !covers || busy }}
                    accessibilityLabel={`${asset.symbol}, balance ${balance(asset)}`}
                    disabled={!covers || busy}
                    onPress={() => setChosen(asset.tokenAddress)}
                    className={cn(
                      'flex-row items-center gap-3 px-4 py-3.5 active:opacity-80',
                      !covers && 'opacity-50',
                    )}
                  >
                    {icon ? (
                      <Image
                        source={getAsset(icon)}
                        style={{ width: 40, height: 40, borderRadius: 20 }}
                        contentFit="contain"
                      />
                    ) : (
                      <View className="h-10 w-10 rounded-full bg-white/10" />
                    )}
                    <View className="flex-1 gap-0.5">
                      <Text className="text-base font-semibold text-white">{asset.symbol}</Text>
                      <Text className="text-[13px] text-white/60">
                        {covers
                          ? `Balance ${balance(asset)}`
                          : `Balance ${balance(asset)} · not enough`}
                      </Text>
                    </View>
                    {isSelected ? <RadioSelectedIcon /> : <RadioUnselectedIcon />}
                  </Pressable>
                </View>
              );
            })
          )}
        </ListCard>
      </View>

      <View className="gap-3">
        <SectionLabel>Summary</SectionLabel>
        <ListCard className="gap-3.5 p-4">
          <SummaryRow label="Solid business account, pre-order" value={usd(regular)} />
          {discount > 0 ? (
            <SummaryRow label="Pre-order discount" value={`−${usd(discount)}`} tone="discount" />
          ) : null}
          <Divider />
          <View className="flex-row items-center justify-between gap-3">
            <Text className="flex-1 text-base font-semibold text-white">
              Total{payment ? ` · paid in ${payment.asset.symbol}` : ''}
            </Text>
            <Text className="text-xl font-semibold text-white">{usd(feeUsd)}</Text>
          </View>
        </ListCard>
      </View>

      <ListCard className="p-4">
        <Text className="text-[13px] leading-[18px] text-white/60">
          After you pay, you’ll add your company details for verification (KYB). Business accounts
          launch in {offer.launchLabel}.
        </Text>
      </ListCard>

      <UsdcOnBaseFundModal
        isOpen={isFundOpen}
        onOpenChange={setIsFundOpen}
        context="business_preorder"
        description="The pre-order is paid from USDC in your wallet on Base."
        shortfall={shortfallUsd > 0 ? `Add at least ${usd(shortfallUsd)} to pay.` : undefined}
      />
    </BusinessPreorderLayout>
  );
}
