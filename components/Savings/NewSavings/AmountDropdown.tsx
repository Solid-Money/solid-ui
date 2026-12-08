import React from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';

import { Text } from '@/components/ui/text';
import { ACCESSIBILITY_TEXT_SCALE } from '@/lib/dynamicType';
import { cn, formatNumber } from '@/lib/utils';

import SelectSheet from './SelectSheet';

/** Preset principals offered by the "Simulate your savings" amount dropdown. */
export const SIMULATE_AMOUNTS = [100, 1000, 10000] as const;

/** `$10,000`, or `€10,000` on the EUR vault. */
const formatAmount = (amount: number, currencySymbol = '$') =>
  `${currencySymbol}${formatNumber(amount, 0, 0)}`;

// Figma: Mona Sans / Medium 500 / 16px / line-height 100%.
const AMOUNT_STYLE = { fontFamily: 'MonaSans_500Medium', fontSize: 16, lineHeight: 16 } as const;

type AmountPillProps = {
  amount: number;
  currencySymbol?: string;
} & React.ComponentProps<typeof Pressable>;

/** Compact "$10,000 ⌄" pill that opens the amount selector. */
export const AmountPill = React.forwardRef<View, AmountPillProps>(
  ({ amount, currencySymbol, ...props }, ref) => {
    return (
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel="Change simulation amount"
        className="max-w-full flex-row items-center gap-1 transition-all active:scale-95 active:opacity-80"
        {...props}
      >
        <Text className="shrink text-white" style={AMOUNT_STYLE}>
          {formatAmount(amount, currencySymbol)}
        </Text>
        <ChevronDown size={18} color="rgba(255,255,255,0.6)" />
      </Pressable>
    );
  },
);
AmountPill.displayName = 'AmountPill';

interface AmountDropdownProps {
  amount: number;
  onSelect: (amount: number) => void;
  /** Defaults to the presets; the funded page adds the user's own balance. */
  amounts?: readonly number[];
  /** The selected vault's currency symbol — `$`, or `€` on the EUR vault. */
  currencySymbol?: string;
  className?: string;
}

/**
 * "$10,000 ⌄" dropdown for the simulation card. Opens a sheet with the preset
 * amounts (100 / 1,000 / 10,000) as buttons in a single row.
 */
const AmountDropdown = ({
  amount,
  onSelect,
  amounts = SIMULATE_AMOUNTS,
  currencySymbol,
  className,
}: AmountDropdownProps) => {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= ACCESSIBILITY_TEXT_SCALE;

  return (
    <View className={cn('items-end', className)}>
      <SelectSheet
        trigger={<AmountPill amount={amount} currencySymbol={currencySymbol} />}
        title="Simulate amount"
      >
        {dismiss => (
          <View className={cn('gap-2 px-5 py-2', !stacked && 'flex-row')}>
            {amounts.map(preset => {
              const active = preset === amount;
              return (
                <Pressable
                  key={preset}
                  onPress={() => {
                    onSelect(preset);
                    dismiss();
                  }}
                  className={cn(
                    'items-center rounded-full px-2 py-3 transition-all active:scale-95',
                    !stacked && 'flex-1',
                    active ? 'bg-white' : 'bg-[#262626]',
                  )}
                >
                  <Text className={cn('text-base font-bold', active ? 'text-black' : 'text-white')}>
                    {formatAmount(preset, currencySymbol)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </SelectSheet>
    </View>
  );
};

export default AmountDropdown;
