import { useMemo } from 'react';

import { isStockVaultType } from '@/constants/stockVaults';
import { VAULTS } from '@/constants/vaults';
import { isVaultOffered, useStockVaultsAccess } from '@/hooks/useStockVaultsAccess';
import { getVaultDepositConfig } from '@/lib/vaults';
import { useSavingStore } from '@/store/useSavingStore';

const useVaultDepositConfig = () => {
  const selectedVaultIndex = useSavingStore(state => state.selectedVault);
  const { isEnabled: isStockVaultsEnabled, isLoading: isAccessLoading } = useStockVaultsAccess();
  const selected = VAULTS[selectedVaultIndex] ?? VAULTS[0];
  // A stored stock vault waits on the access answer: shown as picked, but not to be
  // deposited into until access is confirmed (see DepositToVaultForm).
  const isVaultResolving = isStockVaultType(selected.type) && isAccessLoading;
  // The stored selection outlives access: a stock vault this user is not offered (access
  // revoked, or its request failed) is never deposited into, and the form falls back to the
  // first vault, as the picker, which does not list it, would.
  const vault =
    isVaultResolving || isVaultOffered(selected.type, isStockVaultsEnabled) ? selected : VAULTS[0];
  const depositConfig = useMemo(() => getVaultDepositConfig(vault), [vault]);

  return { vault, depositConfig, isVaultResolving };
};

export default useVaultDepositConfig;
