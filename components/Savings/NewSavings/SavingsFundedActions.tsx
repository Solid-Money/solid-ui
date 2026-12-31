import { Pressable, View } from 'react-native';

import DepositTrigger from '@/components/DepositOption/DepositTrigger';
import SendModal from '@/components/Send/SendModal';
import { TAB_SUMMARY_ACTION_ROW, TabSummaryActionButton } from '@/components/TabSummary';
import { Text } from '@/components/ui/text';
import UnstakeModal from '@/components/Unstake/UnstakeModal';
import { useVaultDepositEntry } from '@/hooks/useVaultDepositEntry';
import { TokenBalance, VaultType } from '@/lib/types';
import { cn } from '@/lib/utils';

// The modals inject onPress via SlotTrigger, so forward props to each Pressable.
const DepositTriggerButton = (props: React.ComponentProps<typeof Pressable>) => (
  <Pressable
    {...props}
    className="h-[50px] flex-1 flex-row items-center justify-center rounded-full bg-white transition-all active:scale-95 active:opacity-80"
  >
    <Text className="text-base font-semibold text-black">Deposit</Text>
  </Pressable>
);

const SecondaryTriggerButton = ({
  label,
  ...props
}: React.ComponentProps<typeof Pressable> & { label: string }) => (
  <Pressable
    accessibilityRole="button"
    {...props}
    className="h-[50px] flex-1 flex-row items-center justify-center rounded-full bg-[#1C1C1C] transition-all active:scale-95 active:opacity-80"
  >
    <Text
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.85}
      className="native:min-w-0 native:shrink text-base font-semibold text-white"
    >
      {label}
    </Text>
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
    <View className={cn(TAB_SUMMARY_ACTION_ROW, isUsdYieldProduct && 'px-0')}>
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
