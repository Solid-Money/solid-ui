import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { type Address, encodeFunctionData, erc20Abi, parseUnits } from 'viem';
import { base, fuse } from 'viem/chains';
import { useBalance, useBlockNumber, useReadContract } from 'wagmi';

import { WRAPPED_FUSE } from '@/constants/addresses';
import { useActivityActions } from '@/hooks/useActivityActions';
import ETHEREUM_TELLER_ABI from '@/lib/abis/EthereumTeller';
import { ADDRESSES, EXPO_PUBLIC_BRIDGE_AUTO_DEPOSIT_ADDRESS } from '@/lib/config';
import {
  captureDepositError,
  depositBreadcrumb,
  DepositContext,
  trackDepositCompleted,
  trackDepositInitiated,
  trackDepositValidated,
} from '@/lib/deposit/telemetry';
import { executeTransactions, USER_CANCELLED_TRANSACTION } from '@/lib/execute';
import { refreshRewardsAfterSavings } from '@/lib/refreshRewardsAfterSavings';
import {
  buildSoFuseBaseDepositCalls,
  getSoFuseMinimumMint,
  isSoFuseBaseConfigured,
  readSoFuseBaseDepositRate,
} from '@/lib/soFuseBase';
import { Status, StatusInfo, TransactionStatus, TransactionType } from '@/lib/types';
import { useDepositStore } from '@/store/useDepositStore';
import { selectedRewardsUserId, useRewardsUpgradeStore } from '@/store/useRewardsUpgradeStore';
import { useUserStore } from '@/store/useUserStore';

import useUser from './useUser';

/** What executeTransactions throws for a Base deposit that reverted on chain, and only then. */
const BASE_DEPOSIT_REVERTED = 'Deposit failed';

type DepositResult = {
  balance: bigint | undefined;
  deposit: (amount: string) => Promise<string | undefined>;
  depositStatus: StatusInfo;
  error: string | null;
  hash: Address | undefined;
};

const useDepositFromSolidFuse = (
  tokenAddress: Address,
  token: string,
  minimumAmount: string = '100',
): DepositResult => {
  const { user, safeAA } = useUser();
  const queryClient = useQueryClient();
  const inFlight = useRef(false);
  const [depositStatus, setDepositStatus] = useState<StatusInfo>({ status: Status.IDLE });
  const [error, setError] = useState<string | null>(null);
  const [hash, setHash] = useState<Address | undefined>();
  const srcChainId = useDepositStore(state => state.srcChainId);
  const { createActivity, updateActivity } = useActivityActions();
  const updateUser = useUserStore(state => state.updateUser);

  const isFuseChain = srcChainId === fuse.id;
  // FUSE on Base is an ERC-20 the Safe deposits into the Base soFUSE teller itself.
  const isBaseChain = srcChainId === base.id && isSoFuseBaseConfigured;
  // Native FUSE exists on Fuse only: 'FUSE' on Base is the ERC-20, never sent as value.
  const isNativeFuse = token === 'FUSE' && isFuseChain;
  const balanceChainId = isBaseChain ? base.id : fuse.id;
  const safeAddress = user?.safeAddress as Address | undefined;

  const { data: blockNumber } = useBlockNumber({
    watch: true,
    chainId: balanceChainId,
    query: {
      enabled: isFuseChain || isBaseChain,
    },
  });

  const { data: erc20Balance, refetch: refetchErc20Balance } = useReadContract({
    abi: erc20Abi,
    address: isBaseChain ? ADDRESSES.base.fuse : tokenAddress,
    functionName: 'balanceOf',
    args: [safeAddress as Address],
    chainId: balanceChainId,
    query: {
      enabled: !!safeAddress && (isBaseChain || (isFuseChain && !isNativeFuse)),
    },
  });

  const { data: nativeBalanceData, refetch: refetchNativeBalance } = useBalance({
    address: safeAddress as `0x${string}` | undefined,
    chainId: fuse.id,
    query: {
      enabled: !!safeAddress && isFuseChain && isNativeFuse,
    },
  });

  const balance = isNativeFuse ? nativeBalanceData?.value : erc20Balance;

  const createEvent = async (amount: string, spender: Address, tokenSymbol: string) => {
    const clientTxId = await createActivity({
      title: `Deposit ${tokenSymbol}`,
      amount,
      symbol: tokenSymbol,
      chainId: srcChainId,
      fromAddress: safeAddress,
      toAddress: spender,
      type: TransactionType.DEPOSIT,
    });
    return clientTxId;
  };

  // In wei: as numbers, two amounts a wei apart can round to the same minimum.
  const meetsMinimum = (amount: string) => {
    try {
      return parseUnits(amount, 18) >= parseUnits(minimumAmount, 18);
    } catch {
      return false;
    }
  };

  /**
   * FUSE on Base: the Safe deposits into the Base soFUSE teller itself, in one user operation,
   * and the shares mint straight to it, as for soETH on Base. Nothing goes through the backend,
   * so the deposit is complete once the operation lands.
   */
  const depositOnBase = async (amount: string) => {
    const accountSession = useRewardsUpgradeStore.getState().session;
    const assertAccount = async () => {
      if (
        !user?.userId ||
        selectedRewardsUserId() !== user.userId ||
        useRewardsUpgradeStore.getState().session !== accountSession
      )
        throw new Error('Account changed. Reopen the deposit for the selected account.');
    };
    const isSponsor = meetsMinimum(amount);
    const ctx: DepositContext = {
      user,
      amount,
      chainId: base.id,
      chainName: 'base',
      depositType: 'solid_wallet',
      depositMethod: 'fuse_solid_base',
      depositDestination: 'savings',
      isSponsor,
      operation: 'deposit_from_solid_fuse',
    };

    let trackingId: string | undefined;
    let cancelled = false;
    let sentUserOpHash: string | undefined;

    try {
      await assertAccount();
      trackDepositInitiated(ctx);

      if (!safeAddress) throw new Error('Solid wallet (Safe) address not found');
      if (!isSoFuseBaseConfigured) throw new Error('FUSE deposits on Base are not available yet');
      if (!isSponsor) throw new Error(`Minimum deposit amount is ${minimumAmount} FUSE`);

      const amountWei = parseUnits(amount, 18);
      if (amountWei <= 0n || balance === undefined || amountWei > balance) {
        throw new Error('Insufficient FUSE balance on Base');
      }

      trackDepositValidated(ctx);
      setDepositStatus({ status: Status.PENDING, message: 'Check Wallet' });
      setError(null);
      depositBreadcrumb('Starting FUSE deposit on Base from Solid wallet', {
        amount,
        safeAddress,
      });

      // Quote the shares at the teller's current rate and refuse to mint far fewer.
      const rate = await readSoFuseBaseDepositRate();
      const transactions = buildSoFuseBaseDepositCalls(
        amountWei,
        getSoFuseMinimumMint(amountWei, rate),
      );

      // Again after the rate read: createActivity files under whichever account is selected now.
      await assertAccount();
      trackingId = await createActivity({
        title: 'Deposit FUSE',
        amount,
        symbol: 'FUSE',
        chainId: base.id,
        fromAddress: safeAddress,
        toAddress: ADDRESSES.base.soFuseVault,
        type: TransactionType.DEPOSIT,
        // FUSE in, soFUSE out: a savings deposit, though its symbol is the coin's.
        metadata: { destinationType: 'PROTOCOL' },
      });

      const smartAccountClient = await safeAA(base, user!.suborgId, user!.signWith);
      await assertAccount();
      const result = await executeTransactions(
        smartAccountClient,
        transactions,
        BASE_DEPOSIT_REVERTED,
        base,
        userOpHash => {
          sentUserOpHash = userOpHash;
          updateActivity(trackingId!, { userOpHash });
        },
        assertAccount,
      );

      if (result === USER_CANCELLED_TRANSACTION) {
        cancelled = true;
        updateActivity(trackingId, { status: TransactionStatus.CANCELLED });
        throw new Error('User cancelled transaction');
      }

      const txHash =
        result &&
        typeof result === 'object' &&
        result.transaction?.status === 'success' &&
        'transactionHash' in result
          ? (result as { transactionHash: `0x${string}` }).transactionHash
          : undefined;
      if (!txHash) throw new Error('FUSE deposit on Base has not been confirmed yet');

      // The teller minted in the same transaction: the deposit is complete.
      updateActivity(trackingId, {
        status: TransactionStatus.SUCCESS,
        hash: txHash,
        url: `${base.blockExplorers.default.url}/tx/${txHash}`,
      });
      setHash(txHash);
      // An old account's receipt must never update the newly selected account.
      if (
        selectedRewardsUserId() !== user!.userId ||
        useRewardsUpgradeStore.getState().session !== accountSession
      )
        return undefined;
      refreshRewardsAfterSavings(queryClient, user!.userId, safeAddress);
      updateUser({ ...user!, isDeposited: true });
      setDepositStatus({ status: Status.SUCCESS });
      trackDepositCompleted(ctx, { transactionHash: txHash });

      return trackingId;
    } catch (error: any) {
      console.error(error);
      // Sent, and only the confirmation could not be read (a timeout, a lost connection): the
      // deposit has most likely landed. Not a failure, or the user deposits again. The activity
      // stays pending with its user operation hash, and the backend's transaction monitor
      // finalizes it from that hash (it watches pending rows with a userOpHash on Base); the
      // form shows it as submitted. executeTransactions throws BASE_DEPOSIT_REVERTED only for a
      // confirmed revert.
      if (trackingId && sentUserOpHash && error?.message !== BASE_DEPOSIT_REVERTED) {
        captureDepositError(error, { ...ctx, depositStatus });
        setDepositStatus({ status: Status.SUCCESS, message: 'Deposit sent, confirming' });
        return trackingId;
      }
      const errMsg = captureDepositError(error, { ...ctx, depositStatus });
      if (trackingId) {
        updateActivity(trackingId, {
          status: cancelled ? TransactionStatus.CANCELLED : TransactionStatus.FAILED,
          metadata: {
            error: error?.message || 'Unknown error',
            failedAt: new Date().toISOString(),
          },
        });
      }
      setDepositStatus({ status: Status.ERROR });
      setError(errMsg);
      throw error;
    }
  };

  const deposit = async (amount: string) => {
    if (token !== 'WFUSE' && token !== 'FUSE') return undefined;
    if (inFlight.current) return undefined;
    if (isBaseChain) {
      if (token !== 'FUSE') return undefined;
      inFlight.current = true;
      try {
        return await depositOnBase(amount);
      } finally {
        inFlight.current = false;
      }
    }
    if (!isFuseChain) return undefined;
    inFlight.current = true;
    const accountSession = useRewardsUpgradeStore.getState().session;
    const assertAccount = async () => {
      if (
        !user?.userId ||
        selectedRewardsUserId() !== user.userId ||
        useRewardsUpgradeStore.getState().session !== accountSession
      )
        throw new Error('Account changed. Reopen the deposit for the selected account.');
    };

    const isSponsor = Number(amount) >= Number(minimumAmount);
    const ctx: DepositContext = {
      user,
      amount,
      chainId: srcChainId,
      chainName: 'fuse',
      depositType: 'solid_wallet',
      depositMethod: 'fuse_solid',
      depositDestination: 'savings',
      isSponsor,
      operation: 'deposit_from_solid_fuse',
    };

    let trackingId: string | undefined;
    let cancelled = false;

    try {
      await assertAccount();
      trackDepositInitiated(ctx);

      if (!safeAddress) {
        throw new Error('Solid wallet (Safe) address not found');
      }

      const spender = EXPO_PUBLIC_BRIDGE_AUTO_DEPOSIT_ADDRESS as Address;

      trackDepositValidated(ctx);

      setDepositStatus({ status: Status.PENDING, message: 'Check Wallet' });
      setError(null);

      depositBreadcrumb('Starting deposit from Solid wallet', {
        amount,
        safeAddress,
        srcChainId,
        token,
        isSponsor,
      });

      const amountWei = parseUnits(amount, 18);
      if (amountWei <= 0n || balance === undefined || amountWei > balance)
        throw new Error('Insufficient confirmed FUSE balance');

      let transactions: { to: Address; data?: `0x${string}`; value?: bigint }[];

      if (token === 'FUSE') {
        const callData = encodeFunctionData({
          abi: ETHEREUM_TELLER_ABI,
          functionName: 'deposit',
          args: [ADDRESSES.fuse.nativeFeeToken, amountWei, BigInt(0)],
        });
        transactions = [
          {
            to: ADDRESSES.fuse.fuseTeller,
            data: callData,
            value: amountWei,
          },
        ];
      } else {
        const callData = encodeFunctionData({
          abi: ETHEREUM_TELLER_ABI,
          functionName: 'deposit',
          args: [WRAPPED_FUSE, amountWei, BigInt(0)],
        });
        transactions = [
          {
            to: WRAPPED_FUSE,
            data: encodeFunctionData({
              abi: erc20Abi,
              functionName: 'approve',
              args: [ADDRESSES.fuse.fuseVault, amountWei],
            }),
          },
          {
            to: ADDRESSES.fuse.fuseTeller,
            data: callData,
            value: 0n,
          },
        ];
      }

      let txHash: `0x${string}` | undefined;

      if (!isSponsor) {
        throw new Error(`Minimum deposit amount is ${minimumAmount} for Fuse deposits`);
      }

      // Create a SINGLE activity up front so there is only one entry in the UI.
      trackingId = await createEvent(amount, spender, token);

      if (transactions.length > 0) {
        const smartAccountClient = await safeAA(fuse, user!.suborgId, user!.signWith);
        await assertAccount();
        const result = await executeTransactions(
          smartAccountClient,
          transactions,
          'Deposit failed',
          fuse,
          userOpHash => {
            // Update the existing activity with the userOpHash (do NOT create a new one)
            updateActivity(trackingId!, {
              userOpHash,
            });
          },
          assertAccount,
        );

        if (result === USER_CANCELLED_TRANSACTION) {
          cancelled = true;
          // Mark the pre-created activity as cancelled
          updateActivity(trackingId, {
            status: TransactionStatus.CANCELLED,
          });
          throw new Error('User cancelled transaction');
        }

        if (
          result &&
          typeof result === 'object' &&
          result.transaction?.status === 'success' &&
          'transactionHash' in result
        ) {
          txHash = (result as { transactionHash: `0x${string}` }).transactionHash;
          // Update the activity with the on-chain transaction hash
          updateActivity(trackingId, {
            status: TransactionStatus.PROCESSING,
            hash: txHash,
          });
        }
      }

      if (!txHash) throw new Error('FUSE deposit has not been confirmed');
      setHash(txHash);
      // An old account's receipt must never update the newly selected account.
      if (
        selectedRewardsUserId() !== user!.userId ||
        useRewardsUpgradeStore.getState().session !== accountSession
      )
        return undefined;
      refreshRewardsAfterSavings(queryClient, user!.userId, safeAddress);

      // On-chain deposit is complete — mark as success directly.
      // No backend createDeposit() call needed since the Safe already
      // deposited to the vault on-chain.
      updateUser({ ...user!, isDeposited: true });
      setDepositStatus({ status: Status.SUCCESS });

      depositBreadcrumb('Deposit from Solid wallet completed successfully', {
        amount,
        transactionHash: txHash,
        safeAddress,
        srcChainId,
        isSponsor,
      });

      trackDepositCompleted(ctx, { transactionHash: txHash });

      return trackingId;
    } catch (error: any) {
      console.error(error);
      const errMsg = captureDepositError(error, { ...ctx, depositStatus });

      // Mark activity as FAILED so it doesn't stay stuck in PENDING
      if (trackingId) {
        updateActivity(trackingId, {
          status: cancelled ? TransactionStatus.CANCELLED : TransactionStatus.FAILED,
          metadata: {
            error: error?.message || 'Unknown error',
            failedAt: new Date().toISOString(),
          },
        });
      }

      setDepositStatus({ status: Status.ERROR });
      setError(errMsg);
      throw error;
    } finally {
      inFlight.current = false;
    }
  };

  useEffect(() => {
    if (isNativeFuse) {
      refetchNativeBalance();
    } else {
      refetchErc20Balance();
    }
  }, [blockNumber, isNativeFuse, refetchNativeBalance, refetchErc20Balance]);

  return {
    balance,
    deposit,
    depositStatus,
    error,
    hash,
  };
};

export default useDepositFromSolidFuse;
