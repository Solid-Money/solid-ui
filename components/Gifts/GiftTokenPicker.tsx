import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronDown } from 'lucide-react-native';

import { useGiftFrame } from '@/components/Gifts/GiftScreen';
import { GiftTokenIcon } from '@/components/Gifts/GiftUi';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Text } from '@/components/ui/text';
import { formatGiftMoney } from '@/lib/gifts/format';
import { giftWorth } from '@/lib/gifts/rules';
import { cn } from '@/lib/utils';

import type { GiftToken } from '@/lib/gifts/types';

export type GiftBalance = { token: GiftToken; units: bigint };

const MARGIN = 16;

const worthOf = ({ token, units }: GiftBalance) =>
  formatGiftMoney(giftWorth(units, token), token.currency);

function TokenRow({ balance }: { balance: GiftBalance }) {
  return (
    <>
      <GiftTokenIcon symbol={balance.token.symbol} />
      <View className="min-w-0 flex-1 gap-[2px]">
        <Text numberOfLines={1} className="text-[16px] font-semibold text-white">
          {balance.token.symbol}
        </Text>
        <Text numberOfLines={1} className="text-[13px] text-white/60">
          {worthOf(balance)}
        </Text>
      </View>
    </>
  );
}

/** What the gift is paid with: the token picked, opening onto all of them. */
export function GiftTokenPicker({
  balances,
  selected,
  onSelect,
}: {
  balances: GiftBalance[];
  selected: GiftBalance;
  onSelect: (token: GiftToken) => void;
}) {
  const insets = useSafeAreaInsets();
  const { columnWidth } = useGiftFrame();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pay with ${selected.token.symbol}, ${worthOf(selected)} available. Change`}
          className="mx-4 mt-4 flex-row items-center gap-3 rounded-[20px] bg-[#1C1C1C] p-[14px] active:opacity-80 web:outline-none web:transition-colors web:hover:bg-[#242424]"
        >
          <TokenRow balance={selected} />
          <ChevronDown size={20} color="#FFFFFF99" />
        </Pressable>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        sideOffset={8}
        insets={{
          top: insets.top + MARGIN,
          bottom: insets.bottom + MARGIN,
          left: MARGIN,
          right: MARGIN,
        }}
        className="rounded-[20px] border-[#FFFFFF14] bg-[#262626] p-[6px]"
        style={{ width: columnWidth - 2 * MARGIN }}
      >
        {balances.map(balance => {
          const isSelected = balance.token.symbol === selected.token.symbol;
          return (
            <DropdownMenuItem
              key={balance.token.symbol}
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${balance.token.symbol}, ${worthOf(balance)} available`}
              onPress={() => onSelect(balance.token)}
              className={cn(
                'native:py-2 gap-3 rounded-[14px] p-2 active:bg-white/10 web:cursor-pointer web:hover:bg-white/[0.06] web:focus:bg-white/[0.06]',
                isSelected && 'bg-white/[0.08]',
              )}
            >
              <TokenRow balance={balance} />
              {isSelected && <Text className="px-1 text-[16px] font-bold text-[#94F27F]">✓</Text>}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
