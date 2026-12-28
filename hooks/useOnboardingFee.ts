import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { minutesToMilliseconds, secondsToMilliseconds } from 'date-fns';
import { Address, erc20Abi, zeroAddress } from 'viem';
import { base } from 'viem/chains';
import { useReadContract } from 'wagmi';

import AccountantAbi from '@/lib/abis/Accountant';
import { confirmOnboardingFee, fetchOnboardingFeeQuote } from '@/lib/api';
import { ADDRESSES } from '@/lib/config';
import { executeTransactions, USER_CANCELLED_TRANSACTION } from '@/lib/execute';
import { ConfirmOnboardingFeeParams, OnboardingFeeProduct } from '@/lib/types';
import { withRefreshToken } from '@/lib/utils';
import {
  assetBalanceUsd,
  buildFeeTransfer,
  FeePayment,
  FeePaymentAsset,
  selectFeePayment,
} from '@/lib/utils/onboardingFee';
import {
  clearPendingPayment,
  describePaymentError,
  describePaymentFailure,
  getPendingPayment,
  PendingPayment,
  setPendingPayment,
} from '@/lib/utils/onboardingFeeRetry';
import { useUserStore } from '@/store/useUserStore';

import useUser from './useUser';

const ONBOARDING_FEE = 'onboardingFee';

/**
 * Where the fee is paid: the user's balance on Base, and only there.
 *
 * Base is where a Solid balance sits, and gas is sponsored there, so the user
 * signs once and pays nothing extra. Both assets are ones the server prices
 * exactly on Base: soUSD at the Base accountant's rate, which is what a Base
 * share redeems at and what the server values it at, and USDC at par.
 *
 * The one place the chain is chosen. The server also accepts Fuse, where the
 * fee was paid before the move (a payment sent there still confirms, as the
 * pending record carries its own chain), and mainnet, for support and manual
 * payments; the app builds neither.
 *
 * soUSD has no Base vault or accountant in a build without them (QA, unless
 * its env points at one); there the user pays in USDC.
 */
const FEE_RAIL = {
  chain: base,
  soUsd:
    ADDRESSES.base.vault !== zeroAddress && ADDRESSES.base.accountant !== zeroAddress
      ? { vault: ADDRESSES.base.vault, accountant: ADDRESSES.base.accountant }
      : undefined,
  usdc: ADDRESSES.base.usdc as Address,
};
const FEE_CHAIN = FEE_RAIL.chain;

/** soUSD's accountant rate is quoted to 6 decimals, like the share itself. */
const SOUSD_RATE_DECIMALS = 6;

/**
 * How often the balances are read again while none of them covers the fee, so
 * money the user adds meanwhile (a deposit, a swap) can be paid with as soon as
 * it lands, without leaving the screen. Only then: a balance that covers the
 * fee has nothing to wait for.
 */
const SHORT_BALANCE_REFRESH_MS = secondsToMilliseconds(15);

const useSelectedUserId = () =>
  useUserStore(state => state.users.find(user => user.selected)?.userId);

/**
 * What this user owes to open a Rain product, and whether they have paid.
 *
 * Short-lived rather than per-session: the fee is configured per country and
 * can be switched off entirely, so a stale quote is a sheet asking for money
 * nobody is collecting. Keyed by user id for the same reason the fee-rate query
 * is — the endpoint carries no address, so one cache entry would otherwise be
 * shared across accounts.
 */
export const useOnboardingFeeQuote = (product: OnboardingFeeProduct, enabled = true) => {
  const userId = useSelectedUserId();

  return useQuery({
    queryKey: [ONBOARDING_FEE, 'quote', product, userId],
    queryFn: async () => withRefreshToken(() => fetchOnboardingFeeQuote(product)),
    staleTime: secondsToMilliseconds(30),
    gcTime: minutesToMilliseconds(5),
    enabled: Boolean(userId) && enabled,
  });
};

/** Credit a payment the user has already made on chain. */
export const useConfirmOnboardingFee = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: ConfirmOnboardingFeeParams) =>
      withRefreshToken(() => confirmOnboardingFee(params)),
    onSuccess: () => {
      // The quote carries `satisfied`, which every gate downstream reads.
      void queryClient.invalidateQueries({ queryKey: [ONBOARDING_FEE] });
    },
  });
};

export type FeePaymentPhase = 'idle' | 'paying' | 'confirming' | 'paid';

export interface OnboardingFeePayment {
  /** The server's quote. Undefined until it loads. */
  feeUsd: number | undefined;
  /** True when nothing is left to pay — settled, or never owed. */
  satisfied: boolean;
  /** Which asset would be spent, and how much of it. */
  payment: FeePayment | undefined;
  /** Every asset the user could pay with, in preference order. */
  assets: FeePaymentAsset[];
  /** Everything the user could pay with, for the "available" line. */
  availableUsd: number;
  /**
   * True when the quote is known and nothing covers it. False while a payment
   * is waiting to be confirmed: that payment is usually what spent the balance.
   */
  insufficientFunds: boolean;
  /**
   * A payment was sent but not yet credited. `pay` confirms it instead of
   * paying again, so it must stay available even with no balance left.
   */
  pendingConfirmation: boolean;
  isLoading: boolean;
  phase: FeePaymentPhase;
  error: string | null;
  /** Pay, then credit it. Resolves true once the fee is settled. */
  pay: () => Promise<boolean>;
}

/**
 * Paying the one-time setup fee, end to end.
 *
 * The transfer and the confirmation are deliberately two steps with the chain
 * in between: the user's money moves first, and the server then reads that
 * transfer back before it credits anything. A failure to confirm is therefore
 * recoverable — the payment exists on chain, and retrying `pay` on a fee that
 * is already settled is answered by the server with "already paid" rather than
 * charging again.
 */
export const useOnboardingFeePayment = (
  product: OnboardingFeeProduct,
  enabled = true,
  /**
   * Pay with this asset rather than the first that covers the fee, when the
   * screen lets the user choose. Ignored when it does not cover the fee.
   */
  preferredToken?: Address,
): OnboardingFeePayment => {
  const { user, safeAA } = useUser();
  const safeAddress = user?.safeAddress as Address | undefined;

  const { data: quote, isLoading: isLoadingQuote } = useOnboardingFeeQuote(product, enabled);
  const { mutateAsync: confirm } = useConfirmOnboardingFee();

  const [phase, setPhase] = useState<FeePaymentPhase>('idle');
  const [error, setError] = useState<string | null>(null);

  const owes = Boolean(quote && !quote.satisfied && quote.feeUsd > 0);
  const canRead = Boolean(safeAddress) && enabled;

  const canReadSoUsd = canRead && Boolean(FEE_RAIL.soUsd);

  const {
    data: soUsdBalance,
    isLoading: isLoadingSoUsd,
    refetch: refetchSoUsd,
  } = useReadContract({
    abi: erc20Abi,
    address: FEE_RAIL.soUsd?.vault,
    functionName: 'balanceOf',
    args: [safeAddress as Address],
    chainId: FEE_CHAIN.id,
    query: { enabled: canReadSoUsd },
  });

  const {
    data: usdcBalance,
    isLoading: isLoadingUsdc,
    refetch: refetchUsdc,
  } = useReadContract({
    abi: erc20Abi,
    address: FEE_RAIL.usdc,
    functionName: 'balanceOf',
    args: [safeAddress as Address],
    chainId: FEE_CHAIN.id,
    query: { enabled: canRead },
  });

  // soUSD is a vault share, so a dollar of it is not a share of it. Priced
  // from the accountant on the chain the share is paid on: the balance list
  // prices a Base share the same way, and the server values the transfer from
  // this same contract, so what the sheet sends is what the server counts.
  const { data: soUsdRateRaw, isLoading: isLoadingRate } = useReadContract({
    abi: AccountantAbi,
    address: FEE_RAIL.soUsd?.accountant,
    functionName: 'getRate',
    chainId: FEE_CHAIN.id,
    query: { enabled: canReadSoUsd },
  });

  const soUsdRate = useMemo(() => {
    if (typeof soUsdRateRaw !== 'bigint') return undefined;
    const rate = Number(soUsdRateRaw) / 10 ** SOUSD_RATE_DECIMALS;
    return Number.isFinite(rate) && rate > 0 ? rate : undefined;
  }, [soUsdRateRaw]);

  /**
   * What the user can pay with, in preference order.
   *
   * soUSD first: it is where a Solid balance normally sits, and spending USDC
   * first would drain the asset the card and the onramp flows expect to find.
   * soUSD is omitted entirely while its rate is unknown rather than priced at
   * 1:1 — guessing the rate low overpays the user's money, guessing it high
   * sends a transfer the server values under the fee.
   */
  const assets = useMemo<FeePaymentAsset[]>(() => {
    const list: FeePaymentAsset[] = [];

    if (FEE_RAIL.soUsd && typeof soUsdBalance === 'bigint' && soUsdRate) {
      list.push({
        tokenAddress: FEE_RAIL.soUsd.vault,
        symbol: 'soUSD',
        decimals: 6,
        balance: soUsdBalance,
        usdPerToken: soUsdRate,
      });
    }

    if (typeof usdcBalance === 'bigint') {
      list.push({
        tokenAddress: FEE_RAIL.usdc,
        symbol: 'USDC',
        decimals: 6,
        balance: usdcBalance,
        usdPerToken: 1,
      });
    }

    return list;
  }, [soUsdBalance, soUsdRate, usdcBalance]);

  const availableUsd = useMemo(
    () => assets.reduce((total, asset) => total + assetBalanceUsd(asset), 0),
    [assets],
  );

  const payment = useMemo(() => {
    if (!quote) return undefined;
    const preferred = preferredToken
      ? assets.filter(asset => asset.tokenAddress === preferredToken)
      : [];
    return selectFeePayment(quote.feeUsd, preferred) ?? selectFeePayment(quote.feeUsd, assets);
  }, [assets, preferredToken, quote]);

  const isLoading =
    isLoadingQuote ||
    (canRead && owes && (isLoadingUsdc || (canReadSoUsd && (isLoadingSoUsd || isLoadingRate))));

  // Short of the fee: read the balances again until one covers it. Each read is
  // refetched only where it is enabled, since a refetch ignores `enabled`.
  const short = canRead && owes && !payment && !isLoading;
  useEffect(() => {
    if (!short) return;
    const timer = setInterval(() => {
      void refetchUsdc();
      if (canReadSoUsd) void refetchSoUsd();
    }, SHORT_BALANCE_REFRESH_MS);
    return () => clearInterval(timer);
  }, [short, canReadSoUsd, refetchUsdc, refetchSoUsd]);

  /**
   * Credit a payment that is already on chain.
   *
   * Clears the pending record only on success, or on a refusal the server will
   * keep giving — a transient failure must leave it in place so the next press
   * re-confirms this payment instead of making another one.
   */
  const settle = useCallback(
    async (account: string, attempt: PendingPayment): Promise<boolean> => {
      setPhase('confirming');
      try {
        const confirmed = await confirm({
          product,
          transactionHash: attempt.transactionHash,
          chainId: attempt.chainId,
        });

        if (!confirmed.satisfied) {
          setPhase('idle');
          setError('We could not confirm your payment. Please contact support.');
          return false;
        }

        clearPendingPayment(account, product);
        setPhase('paid');
        return true;
      } catch (caught) {
        const { message, retryable } = await describePaymentFailure(caught);

        // A settled refusal — the transaction genuinely does not pay this fee,
        // or has already been used. Re-confirming it will never succeed, so the
        // record is dropped and the user can choose to pay again. Deliberately
        // their choice: we do not spend their money a second time on their
        // behalf after telling them the first one failed.
        if (!retryable) clearPendingPayment(account, product);

        setPhase('idle');
        setError(message);
        return false;
      }
    },
    [confirm, product],
  );

  const pay = useCallback(async (): Promise<boolean> => {
    setError(null);

    if (quote?.satisfied) {
      setPhase('paid');
      return true;
    }

    if (!quote || !user || !safeAddress) {
      setError('Your account is still loading. Please try again in a moment.');
      return false;
    }

    // A payment is already on chain and simply was not credited — confirm THAT
    // one rather than sending more money. The transfer is the irreversible
    // half; re-running it because our own bookkeeping call failed is how a user
    // ends up paying twice for one fee.
    //
    // Checked BEFORE anything that reasons about the balance, and that order is
    // the whole point: paying the fee is what takes the money, so the balance
    // of a user with a pending payment is usually no longer enough to cover it.
    // Asking "can you afford this?" first would answer "add funds" to someone
    // who has already paid.
    const pending = getPendingPayment(safeAddress, product);
    if (pending) {
      return await settle(safeAddress, pending);
    }

    const transfer =
      payment &&
      buildFeeTransfer({
        treasuryAddress: quote.treasuryAddress,
        tokenAddress: payment.asset.tokenAddress,
        amount: payment.amount,
      });

    if (!payment || !transfer) {
      // Either nothing covers the fee, or no treasury is configured. Both are
      // "do not build a transfer": one would revert, the other would send the
      // user's money somewhere that does not pay the fee.
      setError(
        payment
          ? 'Payments are temporarily unavailable. Please try again shortly.'
          : 'Add funds to your account to pay the setup fee.',
      );
      return false;
    }

    setPhase('paying');
    try {
      const smartAccountClient = await safeAA(FEE_CHAIN, user.suborgId, user.signWith);
      const result = await executeTransactions(
        smartAccountClient,
        [transfer],
        'Setup fee payment failed',
        FEE_CHAIN,
      );

      if (result === USER_CANCELLED_TRANSACTION) {
        setPhase('idle');
        return false;
      }

      const transactionHash =
        result && typeof result === 'object' && 'transactionHash' in result
          ? (result as { transactionHash: string }).transactionHash
          : undefined;

      if (!transactionHash) {
        // Nothing to confirm against. The transfer may still have landed, so
        // this says "we could not confirm" rather than "it failed" — a retry
        // re-reads the quote and settles if it did.
        setPhase('idle');
        setError('We could not confirm your payment. Please try again.');
        return false;
      }

      // Recorded BEFORE the confirmation is attempted, so a failure anywhere
      // below leaves a record of money that has already moved.
      const attempt: PendingPayment = { transactionHash, chainId: FEE_CHAIN.id };
      setPendingPayment(safeAddress, product, attempt);

      return await settle(safeAddress, attempt);
    } catch (caught) {
      setPhase('idle');
      setError(await describePaymentError(caught));
      return false;
    }
  }, [payment, product, quote, safeAA, safeAddress, settle, user]);

  // Read on every render: it changes only inside `pay`, which also sets state.
  // Scoped to this account's Safe, so after an account switch the next account
  // is never offered — or sent to confirm — a payment it did not make.
  const pendingConfirmation = Boolean(safeAddress && getPendingPayment(safeAddress, product));

  return {
    feeUsd: quote?.feeUsd,
    satisfied: Boolean(quote?.satisfied),
    payment,
    assets,
    availableUsd,
    insufficientFunds: Boolean(quote) && owes && !payment && !isLoading && !pendingConfirmation,
    pendingConfirmation,
    isLoading,
    phase,
    error,
    pay,
  };
};
