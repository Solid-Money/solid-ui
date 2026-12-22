import { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { cn, formatNumber } from '@/lib/utils';

import type { BusinessPreorderOffer } from '@/lib/types/business-preorder';

/** "$50", or "$12.50" when there are cents: how a price is said, not a receipt line. */
export const usd = (amount: number) => `$${formatNumber(amount, 2, 0)}`;

const BRAND = '#94F27F';
const AMBER = '#FFC24B';

/** Section heading above a card, e.g. "How it works". */
export const SectionLabel = ({ children }: { children: ReactNode }) => (
  <Text className="text-base text-white/50">{children}</Text>
);

/** The dark rounded card the design groups rows in. */
export const ListCard = ({ children, className }: { children: ReactNode; className?: string }) => (
  <View className={cn('overflow-hidden rounded-[20px] bg-[#1C1C1C]', className)}>{children}</View>
);

export const Divider = () => <View className="h-px bg-[#2A2A2A]" />;

/** The price, struck-through regular price and discount, at the top of the offer. */
export const PriceHero = ({ offer }: { offer: BusinessPreorderOffer }) => {
  const discounted = offer.regularPriceUsd > offer.priceUsd && offer.discountPercent > 0;
  return (
    <View className="items-center gap-2 pt-2">
      <Text className="text-base text-white/70">Pre-order price</Text>
      <View className="flex-row items-end gap-3">
        <Text className="text-[45px] font-semibold leading-[52px] text-white">
          {usd(offer.priceUsd)}
        </Text>
        {discounted ? (
          <Text className="pb-1.5 text-2xl font-medium text-white/40 line-through">
            {usd(offer.regularPriceUsd)}
          </Text>
        ) : null}
      </View>
      {discounted ? (
        <View className="rounded-full bg-[#94F27F26] px-3 py-1.5">
          <Text className="text-sm font-semibold text-[#94F27F]">{offer.discountPercent}% off</Text>
        </View>
      ) : null}
      <Text className="text-sm text-white/50">
        {discounted ? 'One-time fee · pre-order discount' : 'One-time fee'}
      </Text>
    </View>
  );
};

/** A numbered row of "How it works". */
const StepRow = ({
  number,
  title,
  subtitle,
}: {
  number: number;
  title: string;
  subtitle: string;
}) => (
  <View className="flex-row items-center gap-3 px-4 py-3.5">
    <View className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
      <Text className="text-base font-semibold text-white">{number}</Text>
    </View>
    <View className="flex-1 gap-0.5">
      <Text className="text-base font-semibold text-white">{title}</Text>
      <Text className="text-[13px] text-white/60">{subtitle}</Text>
    </View>
  </View>
);

/** The three steps from paying to an open account. */
export const HowItWorks = ({ launchLabel }: { launchLabel: string }) => (
  <View className="gap-3">
    <SectionLabel>How it works</SectionLabel>
    <ListCard>
      <StepRow
        number={1}
        title="Pay the pre-order"
        subtitle="One-time fee, from your Solid account"
      />
      <Divider />
      <StepRow
        number={2}
        title="Add your company details"
        subtitle="Right after you pay. Company verification opens later"
      />
      <Divider />
      <StepRow
        number={3}
        title="Get in first"
        subtitle={`Business accounts launch in ${launchLabel}`}
      />
    </ListCard>
  </View>
);

export type PillTone = 'green' | 'amber' | 'muted';

/** A status pill with a dot: "Paid · $50", "In review". */
export const StatusPill = ({ tone, label }: { tone: PillTone; label: string }) => {
  const color = tone === 'green' ? BRAND : tone === 'amber' ? AMBER : 'rgba(255,255,255,0.6)';
  return (
    <View
      className={cn(
        'flex-row items-center gap-1.5 rounded-full px-2.5 py-1',
        tone === 'green' && 'bg-[#94F27F26]',
        tone === 'amber' && 'bg-[#FFC24B26]',
        tone === 'muted' && 'bg-white/10',
      )}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
      <Text className="text-[13px] font-semibold" style={{ color }}>
        {label}
      </Text>
    </View>
  );
};

/** The white pill call to action. */
export const PrimaryButton = ({
  label,
  onPress,
  disabled,
  loading,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) => (
  <Button
    variant="default"
    className="h-14 w-full rounded-full border-0"
    onPress={onPress}
    disabled={disabled || loading}
    accessibilityLabel={label}
  >
    {loading ? (
      <ActivityIndicator color="#000" />
    ) : (
      <Text className="text-base font-bold text-black">{label}</Text>
    )}
  </Button>
);

/** The dark pill second action. */
export const SecondaryButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Button
    variant="secondary"
    className="h-14 w-full rounded-full border-0 bg-[#2A2A2A]"
    onPress={onPress}
    accessibilityLabel={label}
  >
    <Text className="text-base font-semibold text-white">{label}</Text>
  </Button>
);

/** The small centred line under the call to action. */
export const Footnote = ({
  children,
  tone = 'muted',
}: {
  children: ReactNode;
  tone?: 'muted' | 'error';
}) => (
  <Text
    className={cn(
      'text-center text-xs leading-[17px]',
      tone === 'error' ? 'text-red-400' : 'text-white/45',
    )}
  >
    {children}
  </Text>
);
