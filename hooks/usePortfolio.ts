import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Address, formatUnits, parseUnits, zeroAddress } from 'viem';
import { base, fuse, mainnet } from 'viem/chains';

import { BASE_SPEND_DEPLOYMENT } from '@/constants/spendModuleDeployments';
import { BASE_V3_DEPLOYED, STOCKS_CORE_MODULE_ADDRESS } from '@/constants/stocksCore';
import { getStockVault } from '@/constants/stockVaults';
import { useMaxAPY, useMaxAPYs } from '@/hooks/useAnalytics';
import { usePendingBaseWithdrawals } from '@/hooks/useBaseWithdrawRequests';
import { useBtcPriceQuery } from '@/hooks/useBtcPriceUsd';
import { useCardDetails } from '@/hooks/useCardDetails';
import { useCardProvider } from '@/hooks/useCardProvider';
import { useCardSpendRegistration } from '@/hooks/useCardSpendRegistration';
import { useCardStatus } from '@/hooks/useCardStatus';
import { eurcPriceUsdQuery } from '@/hooks/useEurcPriceUsd';
import { useCardSpendDeployments } from '@/hooks/useEuroSpendEnablement';
import { useNativePriceQuery } from '@/hooks/useNativePriceUsd';
import { CreditModuleRef, usePortfolioCustody } from '@/hooks/usePortfolioCustody';
import { useStockVaultHoldings } from '@/hooks/useStockVaultHoldings';
import { useTierMembership } from '@/hooks/useTierMembership';
import { useTotalSavingsUSD } from '@/hooks/useTotalSavingsUSD';
import useUser from '@/hooks/useUser';
import { useWalletTokens } from '@/hooks/useWalletTokens';
import { ADDRESSES } from '@/lib/config';
import {
  bridgedShareValues,
  cashValue,
  groupPortfolioCash,
  portfolioShareVaultType,
  portfolioTotals,
  savingsUsdValue,
  sumKnownValues,
  sumPortfolioValues,
  vaultShareHoldings,
} from '@/lib/portfolio';
import {
  gapId,
  getPortfolioVerdictRevision,
  notePortfolioAccount,
  notePortfolioHealth,
  subscribePortfolioVerdict,
} from '@/lib/portfolioHealth';
import { refreshAccountQueries } from '@/lib/refreshAccountQueries';
import { Vault, VaultType } from '@/lib/types';
import { hasCard } from '@/lib/utils';
import { cardHoldsBalance } from '@/lib/utils/cardHelpers';
import { isEurVault, type UsdVaultType } from '@/lib/vaultCurrency';
import { LIVE_VAULTS } from '@/lib/vaults';

/** {@link CREDIT_MODULES} with `address` on Base added, unless it is already there or absent. */
export const withCreditModule = (
  address: Address | null | undefined,
): readonly CreditModuleRef[] =>
  !address ||
  CREDIT_MODULES.some(
    module => module.chainId === base.id && module.address.toLowerCase() === address.toLowerCase(),
  )
    ? CREDIT_MODULES
    : [...CREDIT_MODULES, { chainId: base.id, address }];

/**
 * The vaults this model values per vault: every live vault valued in USD, the stock vaults
 * included. soEURC is held in EUR and has its own `eurYield` entry instead, in euros; its dollar
 * value (EURC's USD price) is added to the Earn total, and so to total assets and net balance.
 */
const PORTFOLIO_VAULTS = LIVE_VAULTS.filter(
  (vault): vault is Vault & { type: UsdVaultType } => !isEurVault(vault.type),
);

/**
 * Every card credit module a Safe can owe to or have collateral escrowed in: the Fuse core and
 * the cores it replaced, and the Base instance (EURC, with its own book of debt and collateral).
 * Leaving one out reads its debt as nothing: a Base borrower's headline would count the
 * collateral's worth but not what is owed against it.
 */
export const CREDIT_MODULES: readonly CreditModuleRef[] = [
  ...[ADDRESSES.fuse.cashModuleV2, ...ADDRESSES.fuse.retiredCashModulesV2]
    .filter(address => !!address && address.toLowerCase() !== zeroAddress)
    .map(address => ({ chainId: fuse.id, address })),
  ...(BASE_SPEND_DEPLOYMENT.moduleAddress
    ? [{ chainId: base.id, address: BASE_SPEND_DEPLOYMENT.moduleAddress }]
    : []),
  // Base's v3 core: a Safe that turned on Stocks owes and escrows there, and nothing on v2.
  { chainId: base.id, address: STOCKS_CORE_MODULE_ADDRESS ?? BASE_V3_DEPLOYED.module },
].filter(
  (module, index, all) =>
    all.findIndex(
      other =>
        other.chainId === module.chainId &&
        other.address.toLowerCase() === module.address.toLowerCase(),
    ) === index,
);

/**
 * The soEURC→EURC rate in the accountant's own 6-decimal fixed point. useVaultExchangeRate reads
 * it as an integer and divides by 10⁶, so the integer comes back exactly from 6 decimal places.
 * Missing or unusable reads as 1:1, as the wallet's soEURC figure does.
 */
const SOEURC_RATE_DECIMALS = 6;
const SOEURC_RATE_ONE = 10n ** BigInt(SOEURC_RATE_DECIMALS);
const soEurcRateUnits = (rate: number | undefined): bigint =>
  rate !== undefined && Number.isFinite(rate) && rate > 0
    ? parseUnits(rate.toFixed(SOEURC_RATE_DECIMALS), SOEURC_RATE_DECIMALS)
    : SOEURC_RATE_ONE;

/** `unpriced.<SYMBOL>`: a holding the price lookups could not value. */
const unpricedGap = (symbol: string | undefined) => gapId('unpriced', symbol || 'unknown');

/** One reconciled model for the home summary and the full Assets screen. */
export function usePortfolio() {
  const { user } = useUser();
  const queryClient = useQueryClient();
  const wallet = useWalletTokens();
  const savings = useTotalSavingsUSD();
  const pendingWithdrawals = usePendingBaseWithdrawals();
  const membership = useTierMembership();
  const registration = useCardSpendRegistration();
  const cardStatus = useCardStatus();
  const cardDetails = useCardDetails();
  const { provider } = useCardProvider();
  const userHasCard = hasCard(cardStatus.data);
  const cardHasOwnBalance = cardHoldsBalance(provider);
  const creditDetailsAvailable = !!registration.position && !registration.readError;
  const hasCardBalance =
    cardHasOwnBalance && (userHasCard || Number(cardDetails.data?.balances.available?.amount) > 0);
  const usdApy = useMaxAPY(VaultType.USDC);
  const fuseApy = useMaxAPY(VaultType.FUSE);
  const ethApy = useMaxAPY(VaultType.ETH);
  const eurApy = useMaxAPY(VaultType.EUR);
  const maxApys = useMaxAPYs();
  // Each stock's USD price, for its holding's amount in stock tokens.
  const { data: stockHoldings } = useStockVaultHoldings();
  const btcApy = useMaxAPY(VaultType.BTC);
  // The backend's v3 core wins over the build's, as for every core choice (`baseV3Addresses`):
  // added when it names one this list does not, so a Safe on it is never valued at nothing owed.
  const { data: spendDeployments } = useCardSpendDeployments();
  const backendV3Module = spendDeployments?.deployments.find(entry => entry.chainId === base.id)
    ?.moduleV3Address as Address | null | undefined;
  const creditModules = useMemo(() => withCreditModule(backendV3Module), [backendV3Module]);
  const custody = usePortfolioCustody({
    userId: user?.userId,
    safeAddress: user?.safeAddress as Address | undefined,
    // Unknown (undefined) until membership loads; null when the user has no lock. Uses the
    // membership's pinned contract, so positions on an older lock are still found.
    lockAddress: membership.data
      ? ((membership.data.lock.lockAddress as Address | null) ?? null)
      : undefined,
    // Custody survives module revocation and does not depend on the spending feature flag.
    creditModules,
  });
  const lockedFuse = custody.locked.data;
  const credit = custody.credit.data;
  const exactSavings = savings.exactValuesByVault;
  const fusePrice = useNativePriceQuery(
    fuse.id,
    'fusePriceUsd',
    (lockedFuse ?? 0) > 0 || (exactSavings?.[VaultType.FUSE] ?? 0) > 0,
  );
  const ethPrice = useNativePriceQuery(
    mainnet.id,
    'ethPriceUsd',
    (exactSavings?.[VaultType.ETH] ?? 0) > 0,
  );
  const btcPrice = useBtcPriceQuery((exactSavings?.[VaultType.BTC] ?? 0) > 0);
  // soEURC escrowed as Base credit collateral is still the user's EUR Yield. Summed exactly in
  // token units (bigint, at the finest decimals among them) and valued in fixed point at the
  // soEURC rate; each figure becomes a number once, for display, like every other on screen.
  const escrowedEur = useMemo(() => {
    const escrowed = (credit?.collateral ?? []).filter(
      token => portfolioShareVaultType(token.contractAddress) === VaultType.EUR,
    );
    if (!escrowed.length) return { shares: 0, valueEur: 0 };
    const decimals = Math.max(...escrowed.map(token => token.contractDecimals));
    const total = escrowed.reduce(
      (sum, token) =>
        sum + BigInt(token.balance) * 10n ** BigInt(decimals - token.contractDecimals),
      0n,
    );
    // 1:1 until the rate is read, as the wallet's soEURC figure does.
    const rate = soEurcRateUnits(savings.eurRate);
    return {
      shares: Number(formatUnits(total, decimals)),
      valueEur: Number(formatUnits((total * rate) / SOEURC_RATE_ONE, decimals)),
    };
  }, [credit, savings.eurRate]);
  const holdsEurYield = (savings.eurValue ?? 0) > 0 || escrowedEur.shares > 0;
  // Values soEURC in dollars: the "≈ $" line beside its euro value, and its part of the totals.
  const eurcPrice = useQuery({ ...eurcPriceUsdQuery, enabled: holdsEurYield });

  const model = useMemo(() => {
    const collateral = (credit?.collateral ?? []).map(token => {
      const walletToken = wallet.tokens.find(
        item =>
          item.chainId === token.chainId &&
          item.contractAddress.toLowerCase() === token.contractAddress.toLowerCase(),
      );
      return {
        ...walletToken,
        ...token,
        commonId: walletToken?.commonId,
        logoUrl: walletToken?.logoUrl,
      };
    });
    const bridged = bridgedShareValues(wallet.tokens);
    const apys: Record<UsdVaultType, typeof usdApy> = {
      ...maxApys,
      [VaultType.USDC]: usdApy,
      [VaultType.FUSE]: fuseApy,
      [VaultType.ETH]: ethApy,
      [VaultType.BTC]: btcApy,
    };

    // Each vault: savings on its own networks + shares bridged elsewhere + shares escrowed as
    // credit collateral. An unknown part leaves the vault showing what is known, flagged.
    const gaps: string[] = [];
    const earnAssets = PORTFOLIO_VAULTS.map(vault => {
      // By address on any chain: a share escrowed on Base is the same product as one on Fuse.
      const heldCollateral = collateral.filter(
        token => portfolioShareVaultType(token.contractAddress) === vault.type,
      );
      const escrowedValue = !credit
        ? undefined
        : sumPortfolioValues(
            heldCollateral.map(token =>
              savingsUsdValue(
                Number(formatUnits(BigInt(token.balance), token.contractDecimals)),
                token.quoteRate,
              ),
            ),
          );
      const bridgedValue = vault.type in bridged ? bridged[vault.type] : 0;
      const parts = sumKnownValues([exactSavings?.[vault.type], bridgedValue, escrowedValue]);
      const vaultKey = String(vault.type).toLowerCase();
      if (exactSavings?.[vault.type] === undefined)
        gaps.push(gapId('savings', vaultKey, savings.exactGapsByVault?.[vault.type] ?? 'unknown'));
      if (bridgedValue === undefined) gaps.push(gapId('bridged', vaultKey));
      // No custody read at all is the `credit` gap below; this is collateral it could not price.
      if (credit && escrowedValue === undefined) gaps.push(gapId('collateral', vaultKey));
      const apy = apys[vault.type];
      const stock = getStockVault(vault.type);
      const price =
        vault.type === VaultType.ETH
          ? Number(ethPrice.data)
          : vault.type === VaultType.FUSE
            ? Number(fusePrice.data)
            : vault.type === VaultType.BTC
              ? Number(btcPrice.data)
              : 1;
      const valueUsd = parts.total;
      const shares = vaultShareHoldings(wallet.tokens, collateral, vault.type);
      // A stock position's amount in stock tokens is its shares (in the wallet and backing
      // credit alike) at the accountant's rate, read whether or not the stock has a price.
      // Unknown, never 0, when the rate could not be read.
      const stockRate = stock ? stockHoldings?.[stock.type]?.rate : undefined;
      const underlyingAmount = stock
        ? shares.shareAmount === undefined
          ? undefined
          : stockRate
            ? shares.shareAmount * stockRate
            : undefined
        : valueUsd !== undefined && price > 0
          ? valueUsd / price
          : undefined;
      return {
        vault,
        valueUsd,
        ...shares,
        isComplete: parts.complete,
        underlyingAmount,
        backsCredit: heldCollateral.length > 0,
        apy: !apy.isAPYsLoading && apy.maxAPY > 0 ? apy.maxAPY : undefined,
      };
    });
    // EUR Yield, held in euros. soEURC escrowed as Base credit collateral is still the user's: it
    // counts here, at the same rate as the wallet's shares (1:1 until the rate is read, as the
    // wallet figure does). Its dollar figure, at EURC's USD price, counts in the Earn total like
    // any other product; unknown (never 0) while that price is missing, so the total is flagged
    // incomplete rather than short by the whole position.
    const usdPerEurc = Number(eurcPrice.data);
    const eurValue =
      savings.eurValue === undefined ? undefined : savings.eurValue + escrowedEur.valueEur;
    // The euro figure shows escrowed shares at 1:1 until the rate is read; a dollar total never
    // counts them at a guessed rate. Wallet shares are covered by the savings hook's own flags.
    const escrowedRateUnknown = escrowedEur.shares > 0 && savings.eurRate === undefined;
    const eurValueUsd =
      eurValue === undefined || escrowedRateUnknown
        ? undefined
        : eurValue === 0
          ? 0
          : usdPerEurc > 0
            ? eurValue * usdPerEurc
            : undefined;
    // A failed soEURC balance read reads as 0 in the savings hook: flag it, or the total is short
    // by the whole position without saying so.
    const eurReadFailed = eurValue === undefined || savings.isEurError;
    if (eurReadFailed) gaps.push(gapId('savings', 'eur'));
    else if (escrowedRateUnknown) gaps.push(gapId('savings', 'eur', 'rate'));
    else if (eurValueUsd === undefined) gaps.push(gapId('price', 'eurc'));

    const earn = sumKnownValues([...earnAssets.map(asset => asset.valueUsd), eurValueUsd]);
    const earnComplete =
      earn.complete && !eurReadFailed && earnAssets.every(asset => asset.isComplete);

    const cashAssets = groupPortfolioCash(wallet.tokens, collateral);
    const walletUnavailable = !!wallet.error && wallet.tokens.length === 0;
    const cash = cashValue(cashAssets);
    const cashTotal = walletUnavailable ? undefined : cash.total;
    // Wallet holdings outside the vaults, split for display: Stablecoins and Crypto.
    const stableAssets = cashAssets.filter(asset => asset.stable);
    const cryptoAssets = cashAssets.filter(asset => !asset.stable);
    const stableTotal = walletUnavailable ? undefined : cashValue(stableAssets).total;
    const cryptoTotal = walletUnavailable ? undefined : cashValue(cryptoAssets).total;
    const cashComplete =
      !walletUnavailable &&
      !wallet.error &&
      wallet.failedChainIds.length === 0 &&
      cash.unpricedCount === 0;
    if (walletUnavailable) gaps.push('wallet');
    else if (wallet.error) gaps.push(gapId('wallet', 'stale'));
    for (const chainId of wallet.failedChainIds) gaps.push(gapId('wallet', 'chain', chainId));
    for (const asset of cashAssets)
      if (asset.valueUsd === undefined) gaps.push(unpricedGap(asset.symbol));

    const lockedTotal =
      lockedFuse === undefined ? undefined : savingsUsdValue(lockedFuse, Number(fusePrice.data));
    const ownCardBalance = hasCardBalance ? cardDetails.data?.balances.available?.amount : '0';
    const cardBalance =
      ownCardBalance !== undefined && Number.isFinite(Number(ownCardBalance))
        ? Number(ownCardBalance)
        : undefined;
    const hasIncompleteCard = cardStatus.isError || (cardHasOwnBalance && cardDetails.isError);
    const debt = credit?.debtUsd;
    if (lockedFuse === undefined) gaps.push('lock');
    else if (lockedTotal === undefined) gaps.push(gapId('price', 'fuse'));
    if (hasIncompleteCard || cardBalance === undefined) gaps.push('card');
    if (!credit) gaps.push('credit');
    if (pendingWithdrawals.withdrawals.some(item => item.amountUsd === undefined))
      gaps.push('withdrawals');
    const totals = portfolioTotals({
      earn: earn.total,
      locked: lockedTotal,
      cash: cashTotal,
      card: hasIncompleteCard ? undefined : cardBalance,
      withdrawing: pendingWithdrawals.totalUsd,
      debt,
      complete:
        earnComplete &&
        cashComplete &&
        pendingWithdrawals.withdrawals.every(item => item.amountUsd !== undefined),
    });

    // An estimate from APY, not a measured change since midnight, over the parts we know.
    // Locked FUSE is soFUSE in the lock, so it earns the FUSE vault rate.
    const periodYield = (periodsPerYear: number) => {
      const rate = (apy: number | undefined) =>
        apy === undefined ? 0 : Math.pow(1 + apy / 100, 1 / periodsPerYear) - 1;
      return (
        earnAssets.reduce((sum, asset) => sum + (asset.valueUsd ?? 0) * rate(asset.apy), 0) +
        (lockedTotal ?? 0) *
          rate(!fuseApy.isAPYsLoading && fuseApy.maxAPY > 0 ? fuseApy.maxAPY : undefined)
      );
    };
    const dailyYield = periodYield(365);
    // Shown instead of the daily figure when that rounds below a cent.
    const monthlyYield = periodYield(12);

    const eurYield =
      eurValue === undefined
        ? undefined
        : {
            valueEur: eurValue,
            valueUsdEstimate: eurValueUsd,
            shareAmount: (savings.eurShares ?? 0) + escrowedEur.shares,
            escrowedShareAmount: escrowedEur.shares,
            backsCredit: escrowedEur.shares > 0,
            apy: !eurApy.isAPYsLoading && eurApy.maxAPY > 0 ? eurApy.maxAPY : undefined,
          };

    return {
      cashAssets,
      cashTotal,
      stableAssets,
      stableTotal,
      cryptoAssets,
      cryptoTotal,
      unpricedCashCount: cash.unpricedCount,
      earnAssets,
      earnTotal: earn.total,
      lockedFuse,
      lockedTotal,
      cardBalance,
      debt,
      dailyYield,
      monthlyYield,
      eurYield,
      pendingWithdrawals: pendingWithdrawals.withdrawals,
      withdrawingTotal: pendingWithdrawals.totalUsd,
      /** Debt owed to the Fuse modules, which the card's spend registration describes. */
      fuseDebt: credit ? (credit.debtUsdByChain[fuse.id] ?? 0) : undefined,
      modelGaps: gaps,
      ...totals,
    };
  }, [
    credit,
    wallet.tokens,
    wallet.error,
    wallet.failedChainIds,
    exactSavings,
    savings.exactGapsByVault,
    usdApy,
    fuseApy,
    ethApy,
    eurApy,
    maxApys,
    stockHoldings,
    btcApy,
    savings.eurValue,
    savings.isEurError,
    savings.eurRate,
    savings.eurShares,
    escrowedEur,
    eurcPrice.data,
    lockedFuse,
    fusePrice.data,
    ethPrice.data,
    btcPrice.data,
    hasCardBalance,
    cardHasOwnBalance,
    cardDetails.data,
    cardDetails.isError,
    cardStatus.isError,
    pendingWithdrawals,
  ]);

  const isLoading =
    wallet.isLoading ||
    savings.isLoading ||
    savings.isEurLoading ||
    (escrowedEur.shares > 0 && savings.isEurRateLoading) ||
    (holdsEurYield && eurcPrice.isLoading) ||
    membership.isLoading ||
    custody.credit.isLoading ||
    custody.locked.isLoading ||
    ((lockedFuse ?? 0) > 0 && fusePrice.isLoading) ||
    cardStatus.isLoading ||
    (cardHasOwnBalance && cardDetails.isLoading);
  // Incomplete: anything missing, unpriced or stale. Never shown to the user and never replaces
  // the figures that did load; it keeps partial figures out of the home snapshot, and its
  // `gaps` (which parts) are retried quietly and reported to developers (lib/portfolioHealth).
  const { modelGaps, fuseDebt, ...portfolio } = model;
  const gaps = useMemo(() => {
    if (isLoading) return [];
    const list = [...modelGaps];
    // A refetch that failed keeps the last figures on screen, but they are no longer current.
    if (custody.credit.isError) list.push('credit');
    if (custody.locked.isError) list.push('lock');
    if (membership.isError) list.push('membership');
    if ((lockedFuse ?? 0) > 0 && fusePrice.isError && !list.includes('price.fuse'))
      list.push('price.fuse');
    // The same for soEURC: valued at the last EURC price after a failed refetch.
    if (holdsEurYield && eurcPrice.isError && !list.includes('price.eurc')) list.push('price.eurc');
    // The same for savings valued at a price whose refetch failed: the savings hook reads the
    // same price queries, and keeps valuing at the last price, so it reports no gap of its own.
    const priceFailed: [UsdVaultType, boolean][] = [
      [VaultType.FUSE, fusePrice.isError],
      [VaultType.ETH, ethPrice.isError],
      [VaultType.BTC, btcPrice.isError],
    ];
    for (const [type, failed] of priceFailed)
      if (failed && (exactSavings?.[type] ?? 0) > 0)
        list.push(gapId('savings', String(type).toLowerCase(), 'price'));
    // A Fuse debt whose position the spend registration could not describe. Debt owed only to
    // Base is described by the card's credit screen, not by this registration.
    if ((fuseDebt ?? 0) > 0 && !creditDetailsAvailable) list.push(gapId('credit', 'details'));
    if (!portfolio.isComplete && !list.length) list.push('unknown');
    return [...new Set(list)].sort();
  }, [
    isLoading,
    modelGaps,
    custody.credit.isError,
    custody.locked.isError,
    membership.isError,
    lockedFuse,
    fusePrice.isError,
    ethPrice.isError,
    btcPrice.isError,
    holdsEurYield,
    eurcPrice.isError,
    exactSavings,
    fuseDebt,
    creditDetailsAvailable,
    portfolio.isComplete,
  ]);
  const isError = !isLoading && gaps.length > 0;
  const gapsKey = gaps.join(',');
  // Moves on when the quiet retries end: this render then reads the queries as the last refetch
  // left them, and its report settles whether the gaps persisted (lib/portfolioHealth).
  const verdictRevision = useSyncExternalStore(
    subscribePortfolioVerdict,
    getPortfolioVerdictRevision,
    getPortfolioVerdictRevision,
  );
  useEffect(() => {
    // While loading the gaps are unknown, but whose portfolio this is already is: another
    // account's gaps and retries end now.
    if (isLoading) notePortfolioAccount(user?.userId);
    else
      notePortfolioHealth(
        queryClient,
        user?.userId,
        gapsKey ? gapsKey.split(',') : [],
        verdictRevision,
      );
  }, [isLoading, gapsKey, queryClient, user?.userId, verdictRevision]);
  const refresh = useCallback(
    () =>
      user?.safeAddress
        ? refreshAccountQueries(queryClient, user.userId, user.safeAddress, true)
        : Promise.resolve(),
    [queryClient, user?.userId, user?.safeAddress],
  );

  // A withdrawal that left the queue has paid its USDC into the wallet. Re-read the wallet
  // now rather than at its next poll, so the amount neither drops out of the total nor
  // counts twice in between. Compared by id: one can pay out as another is queued.
  const pendingIds = pendingWithdrawals.withdrawals.map(item => item.clientTxId).join(',');
  const lastPendingIds = useRef(pendingIds);
  useEffect(() => {
    const current = new Set(pendingIds.split(','));
    const leftQueue =
      !!lastPendingIds.current && lastPendingIds.current.split(',').some(id => !current.has(id));
    if (leftQueue && user?.safeAddress) {
      // Every mounted screen runs this; concurrent refetches share one request.
      void refreshAccountQueries(queryClient, user.userId, user.safeAddress);
    }
    lastPendingIds.current = pendingIds;
  }, [pendingIds, queryClient, user?.userId, user?.safeAddress]);
  return {
    ...portfolio,
    isLoading,
    isError,
    /** Which parts are missing, for diagnostics only (see lib/portfolioHealth). */
    gaps,
    refresh,
    nextUnlockAt: membership.data?.lock.nextUnlockAt,
    hasCardBalance,
    creditDetailsAvailable,
  };
}
