import { Pressable, useWindowDimensions, View } from 'react-native';

import DepositTrigger from '@/components/DepositOption/DepositTrigger';
import SendModal from '@/components/Send/SendModal';
import { TAB_SUMMARY_ACTION_ROW, TabSummaryActionButton } from '@/components/TabSummary';
import { Text } from '@/components/ui/text';
import UnstakeModal from '@/components/Unstake/UnstakeModal';
import { useVaultDepositEntry } from '@/hooks/useVaultDepositEntry';
import { ACCESSIBILITY_TEXT_SCALE } from '@/lib/dynamicType';
import { TokenBalance, VaultType } from '@/lib/types';
import { cn } from '@/lib/utils';

// The modals inject onPress via SlotTrigger, so forward props to each Pressable.
const DepositTriggerButton = (props: React.ComponentProps<typeof Pressable>) => (
  <Pressable
    {...props}
    className="min-h-[50px] flex-1 flex-row items-center justify-center rounded-full bg-white px-3 py-2 transition-all active:scale-95 active:opacity-80"
  >
    <Text className="shrink text-center text-base font-semibold text-black">Deposit</Text>
  </Pressable>
);

const SecondaryTriggerButton = ({
  label,
  ...props
}: React.ComponentProps<typeof Pressable> & { label: string }) => (
  <Pressable
    accessibilityRole="button"
    {...props}
    className="min-h-[50px] flex-1 flex-row items-center justify-center rounded-full bg-[#1C1C1C] px-3 py-2 transition-all active:scale-95 active:opacity-80"
  >
    <Text className="min-w-0 shrink text-center text-base font-semibold text-white">{label}</Text>
  </Pressable>
);

interface SavingsFundedActionsProps {
  /** Vault to pre-select for the deposit (mirrors the chosen APY vault). */
  vaultType: VaultType;
  variant?: 'product' | 'tab';
  sendToken?: TokenBalance;
}

const SavingsFundedActions = ({
  vaultType,
  variant = 'product',
  sendToken,
}: SavingsFundedActionsProps) => {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= ACCESSIBILITY_TEXT_SCALE;
  const { modal, onBeforeOpen } = useVaultDepositEntry(vaultType);
  const isUsdYieldProduct = variant === 'product' && vaultType === VaultType.USDC;
  const deposit =
    variant === 'tab' ? (
      <TabSummaryActionButton label="Deposit" primary className="flex-1" />
    ) : (
      <DepositTriggerButton />
    );
  const withdraw =
    variant === 'tab' ? (
      <TabSummaryActionButton label="Withdraw" className="flex-1" />
    ) : (
      <SecondaryTriggerButton label="Withdraw" />
    );

  return (
    <View
      key={fontScale}
      className={cn(
        TAB_SUMMARY_ACTION_ROW,
        stacked && 'flex-col items-stretch',
        isUsdYieldProduct && 'px-0',
      )}
    >
      <DepositTrigger
        modal={modal}
        preserveSelectedVault
        source="savings_add_funds"
        onBeforeOpen={onBeforeOpen}
        trigger={deposit}
      />
      <UnstakeModal trigger={withdraw} />
      {sendToken ? (
        <SendModal token={sendToken} trigger={<SecondaryTriggerButton label="Send" />} />
      ) : null}
    </View>
  );
};

export default SavingsFundedActions;
