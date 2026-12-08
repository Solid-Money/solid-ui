import { Pressable } from 'react-native';

import { getWalletDepositRow } from '@/components/DepositOption/WalletDepositAddress/constants';
import { Text } from '@/components/ui/text';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { WALLET_DEPOSIT_TOKENS } from '@/constants/walletDepositTokens';
import { useOpenDepositFlow } from '@/hooks/useOpenDepositFlow';
import { useVaultDepositEntry } from '@/hooks/useVaultDepositEntry';
import { LIVE_VAULTS } from '@/lib/vaults';
import { useDepositStore } from '@/store/useDepositStore';

import type { useWalletDepositViewer } from '@/components/DepositOption/WalletDepositAddress/useWalletDepositViewer';
import type { VaultType } from '@/lib/types';

export type CardAssetDeposit = { chainId: number; token: string; symbol: string };

export const getCardAssetVault = ({ chainId, token }: CardAssetDeposit) =>
  LIVE_VAULTS.find(vault =>
    vault.vaults.some(
      share => share.chainId === chainId && share.address.toLowerCase() === token.toLowerCase(),
    ),
  );

const AddButton = ({ name, onPress }: { name: string; onPress: () => void }) => (
  <Pressable
    accessibilityLabel={`Add ${name}`}
    accessibilityRole="button"
    className="shrink-0 rounded-full bg-white/10 px-4 py-[7px] active:opacity-70"
    hitSlop={4}
    onPress={onPress}
  >
    <Text className="text-[14px] font-semibold text-white">Add</Text>
  </Pressable>
);

const AddYield = ({
  name,
  source,
  vaultType,
}: {
  name: string;
  source: string;
  vaultType: VaultType;
}) => {
  const { modal, onBeforeOpen } = useVaultDepositEntry(vaultType);
  const openDepositFlow = useOpenDepositFlow();

  return (
    <AddButton
      name={name}
      onPress={() => {
        onBeforeOpen();
        openDepositFlow({
          modal,
          source,
          buttonText: `Add ${name}`,
          preserveSelectedVault: true,
        });
      }}
    />
  );
};

export default function CardAssetAddButton({
  asset,
  name,
  source,
  viewer,
}: {
  asset: CardAssetDeposit;
  name: string;
  source: string;
  viewer: ReturnType<typeof useWalletDepositViewer>;
}) {
  const vault = getCardAssetVault(asset);
  if (vault) return <AddYield name={name} source={source} vaultType={vault.type} />;

  const { chainId, symbol, token: address } = asset;
  const supportsDeposit =
    WALLET_DEPOSIT_TOKENS.some(
      token =>
        token.symbol === symbol &&
        token.contracts[chainId]?.toLowerCase() === address.toLowerCase(),
    ) && getWalletDepositRow(chainId, symbol, viewer).kind === 'own';
  if (!supportsDeposit) return null;

  return (
    <AddButton
      name={name}
      onPress={() => {
        const { setModal, setWalletDeposit } = useDepositStore.getState();
        setWalletDeposit({
          chainId,
          symbol,
          coin: undefined,
          isChangingToken: false,
          toSafe: true,
        });
        setModal(DEPOSIT_MODAL.OPEN_PUBLIC_ADDRESS);
      }}
    />
  );
}
