import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatUnits } from 'viem';

import SheetIconButton, {
  MODAL_CONTROL_SIZE,
} from '@/components/Card/NewCardDetails/SpendMode/SheetIconButton';
import LifiSwapButton from '@/components/Swap/lifi/LifiSwapButton';
import { DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useDialogEntranceComplete } from '@/components/ui/dialog-entrance';
import { Text } from '@/components/ui/text';
import { useLifiSwapInfo } from '@/hooks/swap/useLifiSwapInfo';
import { SwapField } from '@/lib/types/swap-field';
import { cn } from '@/lib/utils';
import { formatSwapTokenAmount, formatSwapUsd, sanitizeAmountInput } from '@/lib/utils/swap/format';
import { formatEta, sumFeesUsd } from '@/lib/utils/swap/lifi';
import { useSwapState } from '@/store/swapStore';

const compactAmount = (value: string, raw: bigint | undefined, decimals: number): string => {
  if (raw === undefined || (value.split('.')[1]?.length ?? 0) <= 6) return value;
  const formatted = formatSwapTokenAmount({ raw, decimals }, 0, 6);
  const exact = formatUnits(raw, decimals);
  return formatted.startsWith('<') || formatted.replace(/,/g, '') === exact
    ? formatted
    : `≈${formatted}`;
};

const MoveToBaseForm = ({
  isConfirming,
  onConfirmingChange,
  onClose,
}: {
  isConfirming: boolean;
  onConfirmingChange: (busy: boolean) => void;
  onClose: () => void;
}) => {
  const typedValue = useSwapState(state => state.typedValue);
  const typeInput = useSwapState(state => state.actions.typeInput);
  const { fromAsset, fromBalance, fromAmount, quote, isQuoting, isQuoteStale } = useLifiSwapInfo();
  const activeQuote = !isQuoteStale && !isQuoting ? quote : undefined;
  const safeArea = useSafeAreaInsets();
  const [isEditing, setIsEditing] = useState(false);
  const amountInput = useRef<TextInput>(null);
  const amountShown = isEditing
    ? typedValue
    : compactAmount(typedValue, fromAmount, fromAsset?.decimals ?? 18);

  const formOrigin = useRef<View>(null);
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const dialogEntered = useDialogEntranceComplete();
  const measureFormOrigin = useCallback(() => {
    if (Platform.OS !== 'web') {
      formOrigin.current?.measureInWindow((_x, y) => setKeyboardOffset(y));
    }
  }, []);

  useEffect(() => {
    // The drawer entrance moves its window origin without triggering another layout event.
    if (dialogEntered) measureFormOrigin();
  }, [dialogEntered, measureFormOrigin]);

  const setAmount = (amount: string) => typeInput(SwapField.INPUT, amount);
  const fees =
    activeQuote?.totalFee?.amountUsd ??
    (activeQuote?.fees.every(fee => fee.amountUsd !== null)
      ? sumFeesUsd(activeQuote.fees)
      : undefined);
  const getAmount = activeQuote
    ? formatSwapTokenAmount(
        { raw: BigInt(activeQuote.toAmount), decimals: activeQuote.toToken.decimals },
        0,
        6,
      )
    : undefined;
  const minReceived =
    activeQuote && activeQuote.toAmountMin !== activeQuote.toAmount
      ? formatUnits(BigInt(activeQuote.toAmountMin), activeQuote.toToken.decimals)
      : undefined;
  const output =
    activeQuote && getAmount
      ? [
          `${getAmount} ${activeQuote.toToken.symbol}`,
          activeQuote.toAmountUsd ? formatSwapUsd(Number(activeQuote.toAmountUsd)) : undefined,
        ]
          .filter(Boolean)
          .join(' · ')
      : undefined;
  const rows = [
    { label: 'From', value: 'Ethereum' },
    { label: 'To', value: 'Base' },
    { label: 'Fee', value: fees === undefined ? undefined : formatSwapUsd(Number(fees)) },
    {
      label: 'Arrives in',
      value: activeQuote ? formatEta(activeQuote.executionDurationSeconds) : undefined,
    },
    { label: 'You get', value: output },
  ];

  return (
    <View
      ref={formOrigin}
      onLayout={measureFormOrigin}
      collapsable={false}
      className="min-h-0 flex-1"
    >
      <KeyboardAvoidingView
        className="min-h-0 flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        enabled={Platform.OS !== 'web'}
        keyboardVerticalOffset={keyboardOffset}
      >
        <View className="shrink-0 gap-2 pb-4">
          <View className="h-[5px] w-[73px] self-center rounded-full bg-white/25 md:hidden" />
          <DialogHeader className="flex-row items-center gap-2">
            <View style={{ width: MODAL_CONTROL_SIZE }} />
            <DialogTitle className="native:leading-6 min-w-0 flex-1 text-center text-xl font-semibold leading-6 text-white">
              Move ETH to Base
            </DialogTitle>
            <SheetIconButton
              icon="close"
              accessibilityLabel="Close"
              disabled={isConfirming}
              onPress={onClose}
            />
          </DialogHeader>
          <Text className="text-center text-[16px] leading-5 text-white/65">
            Your card uses WETH on Base.
          </Text>
        </View>

        <ScrollView
          className="min-h-0 flex-1"
          contentContainerClassName="gap-4 pb-1"
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
          overScrollMode="never"
        >
          <View className="gap-2 rounded-[20px] bg-[#2B2B2B] p-5">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-[16px] text-white/65">Amount</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Use maximum ETH balance"
                disabled={!fromBalance || !fromAsset || isConfirming}
                onPress={() => {
                  if (!fromAsset || !fromBalance) return;
                  amountInput.current?.blur();
                  setAmount(formatUnits(fromBalance, fromAsset.decimals));
                }}
                className="rounded-full bg-white/15 px-3 py-1.5 active:opacity-70 disabled:opacity-50"
              >
                <Text className="text-[14px] font-semibold text-white">Max</Text>
              </Pressable>
            </View>
            <View className="flex-row items-center gap-2">
              <TextInput
                ref={amountInput}
                accessibilityLabel="Amount in ETH"
                editable={!isConfirming}
                inputMode="decimal"
                returnKeyType="done"
                selectTextOnFocus
                className={cn(
                  'min-w-0 flex-1 p-0 font-semibold leading-10 text-white web:focus:outline-none',
                  amountShown.length > 14 ? 'text-[18px]' : 'text-[30px]',
                )}
                placeholder="0"
                placeholderTextColor="#A3A3A3"
                value={amountShown}
                onFocus={() => setIsEditing(true)}
                onBlur={() => setIsEditing(false)}
                onChangeText={value => setAmount(sanitizeAmountInput(value, fromAsset?.decimals))}
              />
              <Text className="text-[24px] font-semibold text-white">ETH</Text>
            </View>
            {activeQuote?.fromAmountUsd ? (
              <Text className="text-[14px] text-white/65">
                {formatSwapUsd(Number(activeQuote.fromAmountUsd))}
              </Text>
            ) : null}
          </View>

          <View className="gap-4 rounded-[20px] bg-[#2B2B2B] p-5">
            {rows.map(({ label, value }) => (
              <View key={label} className="flex-row justify-between gap-3">
                <Text className="shrink text-[16px] text-white/65">{label}</Text>
                <Text className="shrink text-right text-[16px] font-medium text-white">
                  {value ?? '—'}
                </Text>
              </View>
            ))}
            {minReceived ? (
              <Text className="text-right text-[14px] text-white/65">
                Minimum received {minReceived} {activeQuote?.toToken.symbol}
              </Text>
            ) : null}
          </View>
          <Text className="text-center text-[14px] leading-[18px] text-white/65">
            Once it arrives, your card can use it in this mode. If network gas isn’t covered, we’ll
            ask before you pay.
          </Text>
        </ScrollView>
        <View
          className="shrink-0 pt-3"
          style={{ paddingBottom: Math.max(safeArea.bottom + 12, 20) }}
        >
          <LifiSwapButton
            purpose="card_assets"
            isConfirming={isConfirming}
            onConfirmingChange={onConfirmingChange}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
};

export default MoveToBaseForm;
