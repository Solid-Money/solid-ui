import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { TrendingUp } from 'lucide-react-native';
import { formatUnits } from 'viem';

import CardBottomSheet from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet';
import { sheetBodyInset } from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet.types';
import { Text } from '@/components/ui/text';
import { type StockVault } from '@/constants/stockVaults';
import useDepositFromSolidStock from '@/hooks/useDepositFromSolidStock';
import { isVaultOffered, useStockVaultsAccess } from '@/hooks/useStockVaultsAccess';

import { formatShares, formatStockUsd } from './format';

/** Figma 32604:1531: 10 on top (the handle), 34 under the note. */
const SHEET_TOP = 10;
const SHEET_BOTTOM = 34;

const DetailRow = ({
  label,
  value,
  positive,
}: {
  label: string;
  value: string;
  positive?: boolean;
}) => (
  <View className="flex-row items-center justify-between gap-3 px-4 py-[14px]">
    <Text className="text-[15px] leading-5 text-white/70">{label}</Text>
    <Text
      className="shrink text-right text-[15px] font-semibold leading-5 text-white"
      style={positive ? { color: '#94F27F' } : undefined}
    >
      {value}
    </Text>
  </View>
);

/**
 * "Start earning" (Figma 32604:1531): moves the stock tokens in the wallet into the
 * stock's yield, one passkey confirmation. The user keeps the same shares; they start
 * earning, paid in the same stock.
 */
export default function StartEarningSheet({
  stock,
  isOpen,
  onClose,
  apy,
  priceUsd,
}: {
  stock: StockVault;
  isOpen: boolean;
  onClose: () => void;
  apy: number;
  priceUsd: number | undefined;
}) {
  const { balance, deposit, error } = useDepositFromSolidStock(isOpen ? stock : undefined);
  const { isEnabled: isStockVaultsEnabled } = useStockVaultsAccess();
  // Deposits go only into a yield offered to this user, as the deposit picker's do.
  const isOffered = isVaultOffered(stock.type, isStockVaultsEnabled);
  const [isDepositing, setIsDepositing] = useState(false);
  const decimals = stock.stockToken.decimals;
  const amount = balance !== undefined ? Number(formatUnits(balance, decimals)) : undefined;
  const ticker = stock.ticker;
  const rate = `${apy.toFixed(1)}% APY`;

  const handleStart = async () => {
    if (!isOffered || !balance || balance <= 0n || isDepositing) return;
    setIsDepositing(true);
    try {
      const hash = await deposit(formatUnits(balance, decimals));
      if (hash) onClose();
    } finally {
      setIsDepositing(false);
    }
  };

  return (
    <CardBottomSheet
      isOpen={isOpen}
      onOpenChange={open => {
        if (!open && !isDepositing) onClose();
      }}
      contentKey={`start-earning-${ticker}`}
      designTop={SHEET_TOP}
      designBottom={SHEET_BOTTOM}
    >
      {({ topPadding, presentation }) => (
        <View
          className="items-center"
          style={{ paddingTop: topPadding + 24, paddingHorizontal: sheetBodyInset(presentation) }}
        >
          <View className="h-16 w-16 items-center justify-center rounded-full bg-[#94F27F]/[0.14]">
            <TrendingUp size={30} strokeWidth={1.8} color="#94F27F" />
          </View>
          <Text className="mt-4 text-center text-[22px] font-semibold leading-[28px] text-white">
            {amount !== undefined
              ? `Start earning on ${formatShares(amount)} ${ticker}`
              : 'Start earning'}
          </Text>
          <Text className="mt-[6px] text-center text-[15px] leading-5 text-white/60">
            {`You keep the same shares. They start earning ${rate}, paid in ${ticker} and added to your shares.`}
          </Text>

          <View className="mt-[22px] w-full overflow-hidden rounded-2xl bg-[#262626]">
            <DetailRow
              label="Shares"
              value={
                amount === undefined
                  ? '—'
                  : `${formatShares(amount)} ${ticker}${priceUsd !== undefined ? ` · ${formatStockUsd(amount * priceUsd)}` : ''}`
              }
            />
            <View className="h-px bg-white/[0.08]" />
            <DetailRow label="You'll earn" value={rate} positive />
            <View className="h-px bg-white/[0.08]" />
            <DetailRow label="Paid in" value={`${ticker}, added to your shares`} />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Start earning"
            disabled={!isOffered || !balance || balance <= 0n || isDepositing}
            onPress={handleStart}
            className="mt-[22px] h-[50px] w-full items-center justify-center rounded-full bg-[#94F27F] active:opacity-80 disabled:opacity-50"
          >
            {isDepositing ? (
              <ActivityIndicator color="#121212" />
            ) : (
              <Text className="text-[16px] font-semibold leading-5 text-[#121212]">
                Start earning
              </Text>
            )}
          </Pressable>
          <Text className="mt-[14px] text-center text-[13px] leading-[17px] text-white/50">
            {error ?? "You'll confirm with your passkey."}
          </Text>
        </View>
      )}
    </CardBottomSheet>
  );
}
