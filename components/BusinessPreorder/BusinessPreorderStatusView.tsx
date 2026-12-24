import { Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';

import { BusinessPreorderLayout } from '@/components/BusinessPreorder/BusinessPreorderLayout';
import {
  Divider,
  Footnote,
  ListCard,
  PrimaryButton,
  SecondaryButton,
  StatusPill,
  usd,
} from '@/components/BusinessPreorder/BusinessPreorderParts';
import { Text } from '@/components/ui/text';

import type { BusinessPreorder, BusinessPreorderOffer } from '@/lib/types/business-preorder';
import type { ReactNode } from 'react';

const StatusRow = ({ label, value }: { label: string; value: ReactNode }) => (
  <View className="min-h-[56px] flex-row items-center justify-between gap-3 px-4 py-3.5">
    <Text className="text-[15px] text-white/70">{label}</Text>
    {value}
  </View>
);

/** "2027-06-30" as "June 30, 2027". The day as written, never shifted by a time zone. */
export const formatDeadline = (day: string) => {
  const [year, month, date] = day.split('-').map(Number);
  if (!year || !month || !date) return day;
  return new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, date)));
};

/**
 * The pre-order once paid (Figma "5 · Reserved"): what is done and what comes
 * next. Company verification itself opens later, so this says what is true
 * now: the fee is paid, the details are sent or still needed, and when the
 * account opens.
 */
export function BusinessPreorderStatusView({
  preorder,
  offer,
  onAddDetails,
  onDone,
}: {
  preorder: BusinessPreorder;
  offer: BusinessPreorderOffer;
  onAddDetails: () => void;
  onDone: () => void;
}) {
  const refunded = preorder.status === 'refunded';
  const detailsSent = Boolean(preorder.detailsSubmittedAt);
  const paid = usd(Number(preorder.paidUsd));

  const title = refunded
    ? 'Your pre-order was refunded'
    : detailsSent
      ? 'Your account is reserved'
      : 'Your pre-order is paid';
  const body = refunded
    ? `We refunded your ${paid} pre-order. You can still open a business account when they launch in ${offer.launchLabel}.`
    : detailsSent
      ? `We have your company details. We'll email you when company verification opens, and again when business accounts launch in ${offer.launchLabel}.`
      : `Add your company details to finish reserving your account. Business accounts launch in ${offer.launchLabel}.`;

  return (
    <BusinessPreorderLayout
      title="Solid Business"
      hideBack
      footer={
        refunded || detailsSent ? (
          <>
            <PrimaryButton label="Done" onPress={onDone} />
            {!refunded ? (
              <Footnote>
                Changed your mind? Ask support for a refund until{' '}
                {formatDeadline(offer.refundDeadline)}.
              </Footnote>
            ) : null}
          </>
        ) : (
          <>
            <PrimaryButton label="Add company details" onPress={onAddDetails} />
            <SecondaryButton label="Later" onPress={onDone} />
          </>
        )
      }
    >
      <View className="items-center gap-3.5 pt-7">
        <View
          className={
            refunded
              ? 'h-16 w-16 items-center justify-center rounded-full bg-white/10'
              : 'h-16 w-16 items-center justify-center rounded-full bg-[#94F27F26]'
          }
        >
          <Check size={30} color={refunded ? '#FFFFFF' : '#94F27F'} strokeWidth={2.5} />
        </View>
        <Text className="text-center text-[30px] font-semibold leading-[36px] text-white">
          {title}
        </Text>
        <Text className="text-center text-base leading-[23px] text-white/70">{body}</Text>
      </View>

      <ListCard>
        <StatusRow
          label="Pre-order fee"
          value={
            refunded ? (
              <StatusPill tone="muted" label="Refunded" />
            ) : (
              <StatusPill tone="green" label={`Paid · ${paid}`} />
            )
          }
        />
        {!refunded ? (
          <>
            <Divider />
            <StatusRow
              label="Company details"
              value={
                detailsSent ? (
                  <StatusPill tone="green" label="Sent" />
                ) : (
                  <StatusPill tone="amber" label="Needed" />
                )
              }
            />
          </>
        ) : null}
        <Divider />
        <StatusRow
          label="Business account"
          value={
            <Text className="text-[15px] font-semibold text-white">
              Opens in {offer.launchLabel}
            </Text>
          }
        />
      </ListCard>

      {!refunded && detailsSent ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAddDetails}
          className="items-center py-1 active:opacity-70"
        >
          <Text className="text-[15px] font-medium text-white/70 underline">
            Edit company details
          </Text>
        </Pressable>
      ) : null}
    </BusinessPreorderLayout>
  );
}
