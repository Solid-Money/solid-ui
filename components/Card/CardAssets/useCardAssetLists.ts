import { useMemo } from 'react';
import { base } from 'viem/chains';

import { buildCardAssetLists } from '@/components/Card/CardAssets/cardAssetLists';
import {
  buildSpendableAssetRows,
  withCardCreditRow,
} from '@/components/Card/NewCardDetails/SpendMode/useSpendableAssetRows';
import { useBalances } from '@/hooks/useBalances';
import { useCardCredit } from '@/hooks/useCardCredit';
import { useCardCreditPositions } from '@/hooks/useCardCreditPositions';
import { useAllCardSpendableAssets } from '@/hooks/useCardSpendableBalance';
import { useCollateralOrder } from '@/hooks/useCollateralOrder';
import { useCardSpendDeployments } from '@/hooks/useEuroSpendEnablement';
import useGeoCompliance from '@/hooks/useGeoCompliance';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { useSpendOrder } from '@/hooks/useSpendOrder';
import { useVaultExchangeRate } from '@/hooks/useVaultExchangeRate';
import { withoutExcludedAssets } from '@/lib/utils/cardSpendable';
import { collateralAssetKeyOf, sortByCollateralOrder } from '@/lib/utils/collateralOrder';

export function useCardAssetLists(enabled: boolean) {
  const wallet = useBalances();
  const cashAssets = useAllCardSpendableAssets();
  const spendOrder = useSpendOrder();
  const { order: collateralOrder } = useCollateralOrder();
  const positions = useCardCreditPositions({ enabled });
  const deployments = useCardSpendDeployments();
  const { data: bonus } = useCardCredit();
  const { usdPerEur } = useMainCurrency();
  const { data: soEurRate } = useVaultExchangeRate(
    'EUR',
    cashAssets.some(asset => asset.symbol === 'soEUR'),
  );
  const { isSwapAvailable, isLoading: isCheckingSwapAccess } = useGeoCompliance();
  const baseSpendingOff =
    deployments.data?.deployments.some(
      deployment => deployment.chainId === base.id && deployment.available && !deployment.enabled,
    ) === true;
  const collateral = useMemo(
    () =>
      sortByCollateralOrder(
        [...(positions.data.fuse?.collateral ?? []), ...(positions.data.base?.collateral ?? [])],
        asset => collateralAssetKeyOf(asset.symbol, asset.chainId),
        collateralOrder,
      ),
    [positions.data, collateralOrder],
  );
  const { order, excluded } = spendOrder;
  const lists = useMemo(() => {
    const activeCash = withoutExcludedAssets(cashAssets, excluded);
    const spendable = withCardCreditRow(
      buildSpendableAssetRows(wallet.tokens, activeCash, soEurRate, usdPerEur, order),
      bonus,
    );
    const lists = buildCardAssetLists({
      tokens: wallet.tokens,
      spendable,
      allCash: cashAssets,
      activeCash,
      collateral,
      baseSpendingOff,
      canMove: isSwapAvailable && !isCheckingSwapAccess,
    });
    return { lists, spendableRows: spendable.rows };
  }, [
    wallet.tokens,
    cashAssets,
    excluded,
    order,
    soEurRate,
    usdPerEur,
    bonus,
    collateral,
    baseSpendingOff,
    isSwapAvailable,
    isCheckingSwapAccess,
  ]);

  const walletUnread = wallet.isUnavailable || wallet.unreadChainIds.length > 0;
  const spendRulesFailed = (!deployments.data && deployments.isError) || spendOrder.loadFailed;
  const isLoading =
    wallet.isLoading ||
    (!deployments.data && deployments.isPending && deployments.fetchStatus !== 'idle') ||
    spendOrder.isLoading;
  const retry = () => {
    wallet.retry();
    if (spendRulesFailed) {
      void deployments.refetch();
      void spendOrder.retry();
    }
    void positions.refetch();
  };
  return {
    ...lists,
    canEditSpendOrder: spendOrder.canEdit,
    isLoading,
    isCreditLoading: positions.isLoading,
    walletUnread,
    spendRulesFailed,
    creditRulesFailed: positions.isError,
    retry,
  };
}
