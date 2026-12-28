import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, Keyboard, Platform, Pressable, TextInput, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { Image } from 'expo-image';
import { zodResolver } from '@hookform/resolvers/zod';
import { Address } from 'abitype';
import { Wallet } from 'lucide-react-native';
import { erc20Abi, formatUnits, parseUnits, zeroAddress } from 'viem';
import { base, fuse, mainnet } from 'viem/chains';
import { useBalance, useReadContract } from 'wagmi';
import { z } from 'zod';
import { useShallow } from 'zustand/react/shallow';

import Max from '@/components/Max';
import NeedHelp from '@/components/NeedHelp';
import RenderTokenIcon from '@/components/RenderTokenIcon';
import TierBalanceOutflowNotice from '@/components/TierBalance/TierBalanceOutflowNotice';
import TokenDetails from '@/components/TokenCard/TokenDetails';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { WalletTokenButton } from '@/components/WalletTokenSelector';
import { UNSTAKE_MODAL } from '@/constants/modals';
import { getStockVaultByShareSymbol } from '@/constants/stockVaults';
import { getVaultKey, isSolidTokenSymbol, soFuseDestinationNetwork } from '@/constants/withdraw';
import useBridgeForWithdraw from '@/hooks/useBridgeForWithdraw';
import useBridgeSoEthBaseToMainnet from '@/hooks/useBridgeSoEthBaseToMainnet';
import useBridgeToMainnetSoEth from '@/hooks/useBridgeToMainnetSoEth';
import { useTierBalance, useTierBalanceOutflowWarning } from '@/hooks/useTierBalance';
import { useTokenPriceUsd } from '@/hooks/useToken';
import useUser from '@/hooks/useUser';
import {
  useFuseVaultBalance,
  useSoEthVaultBalance,
  useSoFuseBaseVaultBalance,
  useSoFuseVaultBalance,
} from '@/hooks/useVault';
import { useVaultExchangeRate } from '@/hooks/useVaultExchangeRate';
import { useWalletTokens } from '@/hooks/useWalletTokens';
import useWithdraw from '@/hooks/useWithdraw';
import useWithdrawSoEth from '@/hooks/useWithdrawSoEth';
import useWithdrawSoEurc from '@/hooks/useWithdrawSoEurc';
import useWithdrawSoFuse from '@/hooks/useWithdrawSoFuse';
import useWithdrawSoFuseBase from '@/hooks/useWithdrawSoFuseBase';
import useWithdrawStockVault from '@/hooks/useWithdrawStockVault';
import { ADDRESSES } from '@/lib/config';
import { showFailureSheet } from '@/lib/errors';
import getTokenIcon from '@/lib/getTokenIcon';
import { isSoEthBaseConfigured, SOETH_WITHDRAW_CHAINS } from '@/lib/soEthWithdraw';
import {
  getSoUsdWithdrawChain,
  resumeWithdrawAmount,
  SOUSD_WITHDRAW_CHAIN_ID,
  SOUSD_WITHDRAW_CHAINS,
  SoUsdWithdrawChainId,
} from '@/lib/soUsdWithdraw';
import { sponsoredMinimumCopy, useSponsoredMinimum } from '@/lib/sponsoredMinimum';
import { fixedPointUsd, parseTokenUnits } from '@/lib/tierBalance';
import { Status, TokenType, VaultType } from '@/lib/types';
import { cn, eclipseAddress, formatNumber } from '@/lib/utils';
import { withdrawRevertCopy } from '@/lib/utils/withdrawErrors';
import { formatVaultAmount } from '@/lib/vaultCurrency';
import { useUnstakeStore } from '@/store/useUnstakeStore';
import { selectWithdrawSession, useWithdrawSessionStore } from '@/store/useWithdrawSessionStore';

const RegularWithdrawForm = () => {
  const { user } = useUser();
  // Use useShallow for object selection to prevent unnecessary re-renders
  const { selectedToken, selectedVault, setModal, setTransaction, setSelectedToken } =
    useUnstakeStore(
      useShallow(state => ({
        selectedToken: state.selectedToken,
        selectedVault: state.selectedVault,
        setModal: state.setModal,
        setTransaction: state.setTransaction,
        setSelectedToken: state.setSelectedToken,
      })),
    );

  const { sessions, clearSession } = useWithdrawSessionStore(
    useShallow(state => ({
      sessions: state.sessions,
      clearSession: state.clearSession,
    })),
  );

  // Unfinished withdraw for the selected vault (bridged in a previous session,
  // still waiting on the destination-side withdraw). When present, the flow
  // resumes on step 2 with step 1 disabled and the amount prefilled.
  const session = useMemo(
    () => selectWithdrawSession(sessions, selectedVault, user?.safeAddress),
    [sessions, selectedVault, user?.safeAddress],
  );
  const hasPendingSession = !!session;

  const { ethereumTokens, fuseTokens, baseTokens } = useWalletTokens();

  // Tokens belonging to the vault being withdrawn (scoped to the vault the user
  // picked on the selection screen), sorted by USD value. These back the
  // network dropdown so it only switches network within the same vault.
  const sortedTokens = useMemo(() => {
    const allTokens = [...ethereumTokens, ...fuseTokens, ...baseTokens];
    const vaultTokens = allTokens.filter(token => {
      if (!isSolidTokenSymbol(token.contractTickerSymbol)) return false;
      if (selectedVault) return getVaultKey(token.contractTickerSymbol) === selectedVault;
      return true;
    });
    return vaultTokens.sort((a, b) => {
      const balanceA = Number(formatUnits(BigInt(a.balance || '0'), a.contractDecimals));
      const balanceUSD_A = balanceA * (a.quoteRate || 0);

      const balanceB = Number(formatUnits(BigInt(b.balance || '0'), b.contractDecimals));
      const balanceUSD_B = balanceB * (b.quoteRate || 0);

      return balanceUSD_B - balanceUSD_A; // Descending order
    });
  }, [ethereumTokens, fuseTokens, baseTokens, selectedVault]);

  // The vault only shows a network dropdown when the user holds it on more than
  // one network (e.g. soUSD on both Fuse and Ethereum).
  const hasMultipleNetworks = useMemo(
    () => new Set(sortedTokens.map(token => token.chainId)).size > 1,
    [sortedTokens],
  );

  // Keep a valid token selected for the vault: pick the highest-value one
  // whenever the current selection is missing or belongs to another vault.
  useEffect(() => {
    const isInVault =
      selectedToken &&
      sortedTokens.some(
        token =>
          token.contractAddress === selectedToken.contractAddress &&
          token.chainId === selectedToken.chainId,
      );
    if (!isInVault && sortedTokens.length > 0) {
      setSelectedToken(sortedTokens[0]);
    }
  }, [selectedToken, sortedTokens, setSelectedToken]);

  // Use vault balance for selected token, fallback to Fuse vault balance
  const { data: formattedBalance, isLoading: isLoadingFuseBalance } = useFuseVaultBalance(
    user?.safeAddress as Address,
  );
  const { data: soFuseBalanceWei, isLoading: isLoadingSoFuseBalance } = useSoFuseVaultBalance(
    user?.safeAddress as Address,
  );
  const { data: soEthBalanceWei, isLoading: isLoadingSoEthBalance } = useSoEthVaultBalance(
    user?.safeAddress as Address,
  );
  const { data: soFuseBaseBalanceWei, isLoading: isLoadingSoFuseBaseBalance } =
    useSoFuseBaseVaultBalance(user?.safeAddress as Address);

  const isSoFuse = selectedToken?.contractTickerSymbol?.toLowerCase() === 'sofuse';
  const isSoEth = selectedToken?.contractTickerSymbol?.toLowerCase() === 'soeth';
  // soFUSE withdraws where it sits, in one step: WFUSE on Fuse, or Base FUSE from the Base queue.
  const isSoFuseOnBase = isSoFuse && selectedToken?.chainId === base.id;
  // soEURC withdraws in one step on Base, like soFUSE on Fuse, and is shown in EUR.
  // The new Base deployments report the share's on-chain symbol as soEUR.
  const isSoEurc = getVaultKey(selectedToken?.contractTickerSymbol) === 'EUR';
  // A stock vault's share (soAAPL…) withdraws in one step on Base too, to its stock token.
  const stockVault = getStockVaultByShareSymbol(selectedToken?.contractTickerSymbol);
  // soETH is only withdrawn on Ethereum. Shares on Fuse or Base bridge there in
  // step 1 (Fuse through the paymaster, Base paying the LayerZero fee in Base ETH),
  // then step 2 requests them on the Ethereum queue for WETH.
  const isSoEthOnBase = isSoEth && selectedToken?.chainId === base.id;
  // soETH on Base in a build with no Base soETH teller: it cannot be bridged from here. The Fuse
  // bridge moves the Safe's Fuse shares, not these, so it must not be offered for them.
  const isSoEthOnBaseUnavailable =
    isSoEthOnBase && !isSoEthBaseConfigured && session?.vault !== 'ETH';
  const soEthWithdrawChain = SOETH_WITHDRAW_CHAINS[mainnet.id];
  // soFUSE on Base is estimated at the Base accountant, which its queue pays out at.
  const { data: exchangeRate } = useVaultExchangeRate(
    stockVault?.ticker ??
      (isSoFuse
        ? isSoFuseOnBase
          ? 'FUSE_BASE'
          : 'FUSE'
        : isSoEth
          ? 'ETH'
          : isSoEurc
            ? 'EUR'
            : 'USDC'),
  );
  const tokenType = selectedToken?.type || TokenType.ERC20;
  const isNative = tokenType === TokenType.NATIVE;

  const { data: balanceNative, isLoading: isBalanceNativeLoading } = useBalance({
    address: user?.safeAddress as `0x${string}` | undefined,
    chainId: selectedToken?.chainId,
    query: {
      enabled: !!user?.safeAddress && !!selectedToken && isNative,
    },
  });

  const { data: balanceERC20, isLoading: isBalanceERC20Loading } = useBalance({
    address: user?.safeAddress as `0x${string}` | undefined,
    token:
      selectedToken && !isNative && selectedToken.contractAddress !== zeroAddress
        ? (selectedToken.contractAddress as `0x${string}`)
        : undefined,
    chainId: selectedToken?.chainId,
    query: {
      enabled: !!user?.safeAddress && !!selectedToken && !isNative,
    },
  });

  const balance = isNative ? balanceNative?.value : balanceERC20?.value;
  const isLoading = isNative ? isBalanceNativeLoading : isBalanceERC20Loading;

  // Max and validation work in wei. A JS number can't hold 18 decimals: a
  // soETH balance of 0.361164894291325699 becomes 0.3611648942913257, and
  // withdrawing that reverts because it is more than the Safe holds.
  const { balanceWei, balanceDecimals } = useMemo(() => {
    if (isSoFuse) {
      return {
        balanceWei: (isSoFuseOnBase ? soFuseBaseBalanceWei : soFuseBalanceWei) ?? 0n,
        balanceDecimals: 18,
      };
    }
    // soETH on Fuse reads the Fuse vault; on Ethereum or Base, the selected token's own balance.
    if (isSoEth && selectedToken?.chainId === fuse.id) {
      return { balanceWei: soEthBalanceWei ?? 0n, balanceDecimals: 18 };
    }
    // `??`, not `||`: a read that confirms 0 must not fall back to a stale stored balance.
    if (isSoEth && selectedToken) {
      return { balanceWei: balance ?? BigInt(selectedToken.balance || '0'), balanceDecimals: 18 };
    }
    if (!selectedToken) {
      // soUSD has 6 decimals, which a number holds exactly.
      return {
        balanceWei: formattedBalance ? parseUnits(formattedBalance.toString(), 6) : 0n,
        balanceDecimals: 6,
      };
    }
    return {
      balanceWei: balance ?? BigInt(selectedToken.balance || '0'),
      balanceDecimals: selectedToken.contractDecimals,
    };
  }, [
    isSoFuse,
    isSoFuseOnBase,
    isSoEth,
    selectedToken,
    balance,
    formattedBalance,
    soFuseBalanceWei,
    soFuseBaseBalanceWei,
    soEthBalanceWei,
  ]);

  const balanceAmount = Number(formatUnits(balanceWei, balanceDecimals));

  const bridgeSchema = useMemo(() => {
    const toWei = (val: string) => {
      try {
        return parseUnits(val, balanceDecimals);
      } catch {
        return undefined;
      }
    };
    return z.object({
      amount: z
        .string()
        .trim()
        .refine(val => val !== '' && toWei(val) !== undefined, {
          error: 'Please enter a valid amount',
        })
        .refine(val => (toWei(val) ?? 0n) > 0n, { error: 'Amount must be greater than 0' })
        .refine(val => (toWei(val) ?? 0n) <= balanceWei, {
          error: `Available balance is ${formatNumber(balanceAmount)} ${selectedToken?.contractTickerSymbol || 'soUSD'}`,
        }),
    });
  }, [selectedToken, balanceWei, balanceDecimals, balanceAmount]);

  type WithdrawFormData = { amount: string };

  const {
    control,
    handleSubmit,
    formState: { errors, isValid: isBridgeValid },
    watch,
    reset,
    setError,
    setValue,
    trigger,
  } = useForm<WithdrawFormData>({
    resolver: zodResolver(bridgeSchema) as any,
    mode: Platform.OS === 'web' ? 'onChange' : undefined,
    defaultValues: {
      amount: '',
    },
  });

  const watchedAmount = watch('amount');

  // "You will receive", in fixed point: the typed shares x the rate x (1 - the 0.01% solver fee).
  // The rate comes in as a display number and is fixed to 18 places once; the amount never passes
  // through a float. Display only: the submitted amount is the typed one.
  const payoutEstimate = useMemo(() => {
    if (!watchedAmount) return 0;
    let shares: bigint;
    try {
      shares = parseUnits(watchedAmount, balanceDecimals);
    } catch {
      return 0;
    }
    const rate = parseUnits((exchangeRate ?? 1).toFixed(18), 18);
    const received = (shares * rate * 9_999n) / (10n ** 18n * 10_000n);
    return Number(formatUnits(received, balanceDecimals));
  }, [watchedAmount, balanceDecimals, exchangeRate]);

  // Where soUSD is withdrawn. A resumed withdraw goes where step 1 bridged its
  // shares, whatever token is selected now; a session from before the move has
  // no chain and went to Ethereum. Otherwise shares already on Base or Ethereum
  // are queued where they are, and shares on Fuse bridge to the current hub
  // (Base once it is switched on).
  const tokenWithdrawChainId = getSoUsdWithdrawChain(selectedToken?.chainId);
  const sessionChainId = session?.vault === 'USD' ? (session.chainId ?? 1) : undefined;
  const sessionWithdrawChainId: SoUsdWithdrawChainId | undefined =
    getSoUsdWithdrawChain(sessionChainId);
  // A session on a chain this build cannot withdraw on is never redirected to
  // another chain, where the bridged shares are not: it stays unsubmittable.
  const isSessionChainUnavailable =
    sessionChainId !== undefined && sessionWithdrawChainId === undefined;
  const withdrawChainId = sessionWithdrawChainId ?? tokenWithdrawChainId ?? SOUSD_WITHDRAW_CHAIN_ID;
  const withdrawChain = SOUSD_WITHDRAW_CHAINS[withdrawChainId];

  const { bridge, bridgeStatus } = useBridgeForWithdraw(withdrawChainId);
  const { bridgeSoEth, bridgeSoEthStatus } = useBridgeToMainnetSoEth();
  const { bridgeSoEthFromBase, bridgeSoEthFromBaseStatus } = useBridgeSoEthBaseToMainnet();
  const { withdraw, withdrawStatus, isAllowanceLoading } = useWithdraw(withdrawChainId);
  const { withdrawSoEth, withdrawSoEthStatus } = useWithdrawSoEth(mainnet.id);
  const { withdrawSoFuse, withdrawSoFuseStatus } = useWithdrawSoFuse();
  const { withdrawSoFuseBase, withdrawSoFuseBaseStatus } = useWithdrawSoFuseBase();
  const { withdrawSoEurc, withdrawSoEurcStatus } = useWithdrawSoEurc();
  const { withdrawStockVault, withdrawStockVaultStatus } = useWithdrawStockVault();
  const isBridgeLoading = bridgeStatus === Status.PENDING;
  const isBridgeSoEthLoading =
    bridgeSoEthStatus === Status.PENDING || bridgeSoEthFromBaseStatus === Status.PENDING;
  const isWithdrawLoading = withdrawStatus === Status.PENDING;
  const isWithdrawSoEthLoading = withdrawSoEthStatus === Status.PENDING;
  const isWithdrawSoFuseLoading =
    withdrawSoFuseStatus === Status.PENDING || withdrawSoFuseBaseStatus === Status.PENDING;
  const isWithdrawSoEurcLoading = withdrawSoEurcStatus === Status.PENDING;
  const isWithdrawStockLoading = withdrawStockVaultStatus === Status.PENDING;
  // soEURC and the stock vaults both withdraw through a queue on Base, in one step.
  const isQueueWithdrawLoading = stockVault ? isWithdrawStockLoading : isWithdrawSoEurcLoading;
  const [activeStep, setActiveStep] = useState<1 | 2>(1);

  // Bridging vaults (soUSD, soETH) always render both steps. A token held on
  // Fuse (or soETH on Base) starts on step 1 (bridge); a token already on the
  // withdraw chain (Base or Ethereum for soUSD, Ethereum for soETH) — or an
  // unfinished withdraw resumed from storage — jumps to step 2 (withdraw).
  // soFUSE, soEURC and the stock vaults have no bridge and keep the single-step layout.
  const isUsdVault = !isSoFuse && !isSoEth && !isSoEurc && !stockVault;
  const isEthVault = isSoEth;
  const isOnEthereum = selectedToken?.chainId === 1;
  const isOnWithdrawChain = isUsdVault ? tokenWithdrawChainId !== undefined : isOnEthereum;

  useEffect(() => {
    // While a bridge is in-flight in THIS view, stay on step 1 — onBridgeSubmit
    // advances to step 2 once it completes. The resume session is persisted at
    // broadcast time, so without this guard a freshly-created session would
    // unlock step 2 before the bridged funds have arrived on the other chain.
    if (isBridgeLoading || isBridgeSoEthLoading) return;
    setActiveStep(hasPendingSession || isOnWithdrawChain ? 2 : 1);
  }, [hasPendingSession, isOnWithdrawChain, isBridgeLoading, isBridgeSoEthLoading]);

  // Step 1 can only bridge from the paymaster's minimum (0.1 soUSD when this
  // was written); below it every try reverted as "Couldn't withdraw".
  const { data: bridgeMinimum } = useSponsoredMinimum(
    isUsdVault ? ADDRESSES.fuse.teller : undefined,
  );

  // The soUSD shares on the withdraw chain. The bridge fee comes out of the
  // shares step 1 sends, so fewer arrive than were sent: a resumed step 2
  // prefilled with the sent amount asked for shares that weren't there and
  // reverted on every retry, leaving the user's funds parked on that chain.
  const { data: arrivedShares } = useReadContract({
    abi: erc20Abi,
    address: withdrawChain.vault,
    functionName: 'balanceOf',
    args: [user?.safeAddress as Address],
    chainId: withdrawChain.chain.id,
    query: {
      enabled: !!user?.safeAddress && session?.vault === 'USD',
      // The shares may still be on their way when step 2 opens: read again
      // every 15 s while fewer than were sent are there (arrivals fall short
      // of it by the bridge fee), for up to half an hour after step 1.
      refetchInterval: query => {
        if (!session || session.vault !== 'USD') return false;
        const shares = query.state.data;
        const waiting = shares === undefined || shares < parseUnits(session.amount, 6);
        return waiting && Date.now() - session.createdAt < 30 * 60 * 1000 ? 15_000 : false;
      },
    },
  });

  // What a resumed withdraw can take: what step 1 sent, or what arrived if less.
  const resumeAmount = useMemo(() => {
    if (!session) return undefined;
    return session.vault === 'USD'
      ? resumeWithdrawAmount(session.amount, arrivedShares)
      : session.amount;
  }, [session, arrivedShares]);

  // Prefill the amount from a resumed session so the user does not have to
  // re-enter what they already bridged, again once the arrived shares load.
  const prefilledVaultRef = useRef<string | null>(null);
  useEffect(() => {
    const key = session && resumeAmount ? `${session.vault}:${resumeAmount}` : null;
    if (session && resumeAmount && key && prefilledVaultRef.current !== key) {
      prefilledVaultRef.current = key;
      setValue('amount', resumeAmount);
      trigger('amount');
    }
    if (!session && selectedVault && prefilledVaultRef.current?.startsWith(`${selectedVault}:`)) {
      prefilledVaultRef.current = null;
    }
  }, [session, resumeAmount, selectedVault, setValue, trigger]);

  // Under the amount: dollars from the share's USD quote, or euros for soEURC,
  // which has no USD quote and is never shown in dollars.
  const amountValueLabel = useMemo(() => {
    if (isSoEurc) {
      return formatVaultAmount(Number(watchedAmount || 0) * (exchangeRate ?? 1), VaultType.EUR);
    }
    if (!selectedToken) return '$0.00';
    return `$${formatNumber(Number(watchedAmount || 0) * (selectedToken?.quoteRate || 0), 2)}`;
  }, [isSoEurc, exchangeRate, selectedToken, watchedAmount]);

  // What this withdrawal takes out of Earn, in dollars, for the "Hold in Earn"
  // warning: the share's USD quote, or for soEURC its euro value at the EURC
  // price — fetched only for someone the route is staged to.
  const { relevant: tierBalanceTrack } = useTierBalance();
  const { data: eurcPriceUsd } = useTokenPriceUsd(isSoEurc && tierBalanceTrack ? 'EURC' : '');
  // In fixed point: the share amount is parsed to base units, never to a float.
  const outflowUsd = useMemo(() => {
    const decimals = selectedToken?.contractDecimals;
    if (decimals === undefined) return 0;
    const units = parseTokenUnits(watchedAmount ? String(watchedAmount) : undefined, decimals);
    if (isSoEurc) {
      // No warning until the rate loads, rather than shares valued at par.
      if (exchangeRate === undefined) return undefined;
      return fixedPointUsd(units, decimals, exchangeRate, Number(eurcPriceUsd) || 0);
    }
    return fixedPointUsd(units, decimals, selectedToken?.quoteRate || 0);
  }, [
    watchedAmount,
    isSoEurc,
    exchangeRate,
    eurcPriceUsd,
    selectedToken?.contractDecimals,
    selectedToken?.quoteRate,
  ]);
  const { warning: tierBalanceWarning, proceed: proceedPastWarning } = useTierBalanceOutflowWarning(
    'withdraw',
    outflowUsd,
  );

  const handleTokenSelectorPress = () => {
    setModal(UNSTAKE_MODAL.OPEN_TOKEN_SELECTOR);
  };

  const handleMaxPress = () => {
    if (balanceWei > 0n) {
      const maxAmount = formatUnits(balanceWei, balanceDecimals);
      setValue('amount', maxAmount);
      trigger('amount');
    }
  };

  const onBridgeSubmit = async (data: WithdrawFormData) => {
    proceedPastWarning();
    if (bridgeMinimum !== undefined && parseUnits(String(data.amount), 6) < bridgeMinimum) {
      setError('amount', {
        message: sponsoredMinimumCopy('withdrawal', bridgeMinimum, 'soUSD'),
      });
      return;
    }
    try {
      await bridge(data.amount.toString());
      setTransaction({
        amount: Number(data.amount),
        symbol: 'soUSD',
      });
      setActiveStep(2);
    } catch (error) {
      void showFailureSheet(error, {
        action: 'withdraw',
        body: withdrawRevertCopy(error),
        details: { amount: String(data.amount), token: 'soUSD' },
      });
    }
  };

  const onSwapSubmit = async (data: WithdrawFormData) => {
    proceedPastWarning();
    if (isSessionChainUnavailable) return;
    try {
      const transaction = await withdraw(data.amount.toString());
      setTransaction({
        amount: Number(watchedAmount),
        symbol: 'soUSD',
      });
      clearSession('USD');
      reset(); // Reset form after successful transaction
      setModal(UNSTAKE_MODAL.OPEN_TRANSACTION_STATUS);
      Toast.show({
        type: 'success',
        text1: 'Withdrawal transaction submitted',
        text2: `${data.amount} ${selectedToken?.contractTickerSymbol || 'soUSD'}`,
        props: {
          badgeText: 'Onchain',
          link: `${withdrawChain.chain.blockExplorers?.default.url}/tx/${transaction.transactionHash}`,
          linkText: eclipseAddress(transaction.transactionHash),
          image: getTokenIcon({
            tokenSymbol: 'soUSD',
          }),
        },
      });
    } catch (error) {
      void showFailureSheet(error, {
        action: 'withdraw',
        body: withdrawRevertCopy(error),
        details: { amount: String(data.amount), token: 'soUSD' },
      });
    }
  };

  const onSoFuseSubmit = async (data: WithdrawFormData) => {
    proceedPastWarning();
    // Read before the await: the selection can change while the request is out.
    const onBase = isSoFuseOnBase;
    try {
      const transaction = onBase
        ? await withdrawSoFuseBase(data.amount.toString())
        : await withdrawSoFuse(data.amount.toString());
      setTransaction({
        amount: Number(data.amount),
        symbol: 'FUSE',
      });
      reset();
      setModal(UNSTAKE_MODAL.OPEN_TRANSACTION_STATUS);
      Toast.show({
        type: 'success',
        text1: 'Withdraw submitted',
        text2: `${data.amount} soFUSE → ${onBase ? 'FUSE on Base' : 'WFUSE on Fuse'}`,
        props: {
          badgeText: 'Onchain',
          link: onBase
            ? `${base.blockExplorers.default.url}/tx/${transaction.transactionHash}`
            : `https://explorer.fuse.io/tx/${transaction.transactionHash}`,
          linkText: eclipseAddress(transaction.transactionHash),
          image: getTokenIcon({ tokenSymbol: 'FUSE' }),
        },
      });
    } catch (error) {
      void showFailureSheet(error, {
        action: 'withdraw',
        body: withdrawRevertCopy(error),
        details: { amount: String(data.amount), token: 'soFUSE' },
      });
    }
  };

  const onSoEurcSubmit = async (data: WithdrawFormData) => {
    proceedPastWarning();
    try {
      const transaction = await withdrawSoEurc(data.amount.toString());
      setTransaction({
        amount: Number(data.amount),
        symbol: 'soEURC',
      });
      reset();
      setModal(UNSTAKE_MODAL.OPEN_TRANSACTION_STATUS);
      Toast.show({
        type: 'success',
        text1: 'Withdraw submitted',
        text2: `${data.amount} soEURC → EURC on Base`,
        props: {
          badgeText: 'Onchain',
          link: `${base.blockExplorers.default.url}/tx/${transaction.transactionHash}`,
          linkText: eclipseAddress(transaction.transactionHash),
          image: getTokenIcon({ tokenSymbol: 'EURC' }),
        },
      });
    } catch (error) {
      void showFailureSheet(error, {
        action: 'withdraw',
        body: withdrawRevertCopy(error),
        details: { amount: String(data.amount), token: 'soEURC' },
      });
    }
  };

  const onStockSubmit = async (data: WithdrawFormData) => {
    if (!stockVault) return;
    try {
      const transaction = await withdrawStockVault(stockVault, data.amount.toString());
      setTransaction({
        amount: Number(data.amount),
        symbol: stockVault.shareSymbol,
      });
      reset();
      setModal(UNSTAKE_MODAL.OPEN_TRANSACTION_STATUS);
      Toast.show({
        type: 'success',
        text1: 'Withdraw submitted',
        text2: `${data.amount} ${stockVault.shareSymbol} → ${stockVault.stockToken.symbol} on Base`,
        props: {
          badgeText: 'Onchain',
          link: `${base.blockExplorers.default.url}/tx/${transaction.transactionHash}`,
          linkText: eclipseAddress(transaction.transactionHash),
          image: getTokenIcon({ tokenSymbol: stockVault.stockToken.symbol }),
        },
      });
    } catch (error) {
      void showFailureSheet(error, {
        action: 'withdraw',
        body: withdrawRevertCopy(error),
        details: { amount: String(data.amount), token: stockVault.shareSymbol },
      });
    }
  };

  const onBridgeSoEthSubmit = async (data: WithdrawFormData) => {
    proceedPastWarning();
    try {
      // Base shares pay their own LayerZero fee in Base ETH; Fuse shares go through the paymaster.
      await (isSoEthOnBase ? bridgeSoEthFromBase : bridgeSoEth)(data.amount.toString());
      setTransaction({
        amount: Number(data.amount),
        symbol: 'soETH',
      });
      setActiveStep(2);
    } catch (error) {
      void showFailureSheet(error, {
        action: 'withdraw',
        body: withdrawRevertCopy(error),
        details: { amount: String(data.amount), token: 'soETH' },
      });
    }
  };

  const onWithdrawSoEthSubmit = async (data: WithdrawFormData) => {
    proceedPastWarning();
    try {
      const transaction = await withdrawSoEth(data.amount.toString());
      setTransaction({
        amount: Number(watchedAmount),
        symbol: 'soETH',
      });
      clearSession('ETH');
      reset();
      setModal(UNSTAKE_MODAL.OPEN_TRANSACTION_STATUS);
      Toast.show({
        type: 'success',
        text1: 'Withdraw submitted',
        text2: `${data.amount} soETH → WETH on ${soEthWithdrawChain.name}`,
        props: {
          badgeText: 'Onchain',
          link: `${soEthWithdrawChain.chain.blockExplorers?.default.url}/tx/${transaction.transactionHash}`,
          linkText: eclipseAddress(transaction.transactionHash),
          image: getTokenIcon({ tokenSymbol: 'WETH' }),
        },
      });
    } catch (error) {
      void showFailureSheet(error, {
        action: 'withdraw',
        body: withdrawRevertCopy(error),
        details: { amount: String(data.amount), token: 'soETH' },
      });
    }
  };

  // soEURC and the stock vaults read their balance from the selected token itself (the generic
  // ERC-20 read above); soFUSE reads its own vault on the chain it sits on.
  const isVaultBalanceLoading = isSoFuse
    ? isSoFuseOnBase
      ? isLoadingSoFuseBaseBalance
      : isLoadingSoFuseBalance
    : isSoEth
      ? selectedToken?.chainId === fuse.id
        ? isLoadingSoEthBalance
        : isLoading
      : isSoEurc || stockVault
        ? isLoading
        : isLoadingFuseBalance;
  // A Base soFUSE balance read that finished without data (failed) is unknown, not zero: it shows
  // as unavailable and blocks the withdrawal, rather than reading as an empty position.
  const isSoFuseBaseBalanceUnavailable =
    isSoFuseOnBase && !isLoadingSoFuseBaseBalance && soFuseBaseBalanceWei === undefined;

  const isWithdrawFormDisabled = () => {
    return (
      isVaultBalanceLoading ||
      isSoFuseBaseBalanceUnavailable ||
      !isBridgeValid ||
      !watchedAmount ||
      (isSoEth ? isBridgeSoEthLoading : isBridgeLoading) ||
      (isSoFuse
        ? isWithdrawSoFuseLoading
        : isSoEth
          ? isWithdrawSoEthLoading
          : isSoEurc || stockVault
            ? isQueueWithdrawLoading
            : isWithdrawLoading) ||
      !selectedToken
    );
  };

  const destinationSymbol =
    stockVault?.stockToken.symbol ??
    (isSoFuse ? 'FUSE' : isSoEth ? 'WETH' : isSoEurc ? 'EURC' : 'USDC');
  const destinationLabel = isSoFuse
    ? `${isSoFuseOnBase ? 'FUSE' : 'WFUSE'} on ${soFuseDestinationNetwork(selectedToken?.chainId)}`
    : isSoEth
      ? `WETH on ${soEthWithdrawChain.name}`
      : isSoEurc || stockVault
        ? `${destinationSymbol} on Base`
        : `USDC on ${withdrawChain.name}`;

  return (
    <Pressable onPress={Platform.OS === 'web' ? undefined : Keyboard.dismiss}>
      <View className="gap-4">
        <View className="gap-4">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-medium opacity-70">Amount</Text>
            {selectedToken && (
              <View className="flex-row items-center gap-2">
                <Wallet size={16} color="#ffffff80" />
                <Text className="text-base opacity-50">
                  {isLoading || isVaultBalanceLoading
                    ? '...'
                    : isSoFuseBaseBalanceUnavailable
                      ? 'Balance unavailable'
                      : `${formatNumber(balanceAmount, 2)} ${selectedToken.contractTickerSymbol}`}
                </Text>
                {balanceAmount > 0 && !hasPendingSession && <Max onPress={handleMaxPress} />}
              </View>
            )}
          </View>
          <View className="flex-row items-center justify-between gap-2 rounded-2xl bg-card p-4">
            <View className="min-w-0 flex-1">
              <Controller
                control={control}
                name="amount"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    className={cn(
                      'flex-1 text-3xl font-semibold text-white web:focus:outline-none',
                      // Resumed withdraws are locked to the amount already bridged.
                      hasPendingSession && 'opacity-60',
                    )}
                    placeholder="0.0"
                    placeholderTextColor="#ffffff80"
                    value={value}
                    onChangeText={text => {
                      onChange(text);
                    }}
                    onBlur={onBlur}
                    editable={!hasPendingSession}
                    keyboardType="decimal-pad"
                    style={{ minWidth: 80 }}
                    returnKeyType="done"
                  />
                )}
              />

              <Text className="text-sm opacity-50">{amountValueLabel}</Text>
            </View>

            <WalletTokenButton
              selectedToken={selectedToken}
              onPress={handleTokenSelectorPress}
              disabled={!hasMultipleNetworks}
            />
          </View>
          {errors.amount && (
            <Text className="text-sm text-red-400">{errors.amount.message as string}</Text>
          )}
        </View>
        {/* To */}
        <View className="mb-4 mt-4 gap-2">
          <Text className="text-base font-medium opacity-70">To</Text>
          <View className="flex-row items-center justify-between gap-2 rounded-2xl bg-card p-4">
            <View className="flex-row items-center gap-1.5">
              <RenderTokenIcon
                tokenIcon={getTokenIcon({
                  tokenSymbol: destinationSymbol,
                  size: 28,
                })}
                size={28}
              />
              <View className="flex-col">
                <Text className="text-base">{destinationLabel}</Text>
              </View>
            </View>
          </View>
        </View>
        <TokenDetails>
          <View className="flex-row items-center justify-between gap-2 px-5 py-6 md:gap-10 md:p-5">
            <View className="flex-row items-center gap-2">
              <Text className="text-base text-muted-foreground">Destination</Text>
            </View>
            <View className="ml-auto shrink-0 flex-row items-center gap-2">
              <Wallet size={24} color="white" />
              <Text className="text-base font-semibold">Wallet</Text>
            </View>
          </View>
          <View className="flex-row items-center justify-between gap-2 px-5 py-6 md:gap-10 md:p-5">
            <Text className="text-base text-muted-foreground">Solver fee</Text>
            <View className="ml-auto shrink-0 flex-row items-baseline gap-2">
              <Text className="text-base font-semibold">0.01%</Text>
            </View>
          </View>
          <View className="flex-row items-center justify-between gap-2 px-5 py-6 md:gap-10 md:p-5">
            <Text className="text-base text-muted-foreground">You will receive</Text>
            <View className="ml-auto shrink-0 flex-row items-baseline gap-2">
              <Text className="text-base font-semibold">
                {`${formatNumber(payoutEstimate)} ${destinationSymbol}`}
              </Text>
            </View>
          </View>
        </TokenDetails>
        <TierBalanceOutflowNotice warning={tierBalanceWarning} />
        <Text className="text-base font-medium opacity-70">Actions</Text>
        <TokenDetails>
          {isSoFuse ? (
            <View className="px-5 py-6 md:p-5">
              <View className="mb-4 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <RenderTokenIcon
                    tokenIcon={getTokenIcon({ tokenSymbol: 'soFUSE', size: 22 })}
                    size={22}
                  />
                  <Text className="text-base font-bold text-white">Withdraw to FUSE</Text>
                </View>
                {/* The Base queue, like soEURC's: an estimate, not a promise. */}
                {isSoFuseOnBase ? (
                  <Text className="text-base font-medium text-muted-foreground">
                    Usually within 3 days
                  </Text>
                ) : null}
              </View>
              <Button
                variant="brand"
                className="h-[48px] rounded-[12px] web:disabled:hover:bg-brand"
                onPress={handleSubmit(onSoFuseSubmit)}
                disabled={isWithdrawFormDisabled() || isWithdrawSoFuseLoading}
              >
                {isWithdrawSoFuseLoading ? (
                  <ActivityIndicator color="black" />
                ) : (
                  <View className="flex-row items-center gap-2">
                    <Image
                      source={require('@/assets/images/key.png')}
                      tintColor="#18181b"
                      className="h-6 w-6"
                      contentFit="contain"
                    />
                    <Text className="text-base font-bold" style={{ color: '#18181b' }}>
                      Withdraw
                    </Text>
                  </View>
                )}
              </Button>
            </View>
          ) : isSoEurc || stockVault ? (
            <View className="px-5 py-6 md:p-5">
              <View className="mb-4 flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <RenderTokenIcon
                    tokenIcon={getTokenIcon({
                      tokenSymbol: stockVault?.shareSymbol ?? 'soEURC',
                      size: 22,
                    })}
                    size={22}
                  />
                  <Text className="text-base font-bold text-white">
                    Withdraw to {destinationSymbol}
                  </Text>
                </View>
                {/* An estimate: the queue keeps a request open for at least three days and a solver
                    usually fills it well within them, but nothing guarantees a payout by then. */}
                <Text className="text-base font-medium text-muted-foreground">
                  Usually within 3 days
                </Text>
              </View>
              <Button
                variant="brand"
                className="h-[48px] rounded-[12px] web:disabled:hover:bg-brand"
                onPress={handleSubmit(stockVault ? onStockSubmit : onSoEurcSubmit)}
                disabled={isWithdrawFormDisabled() || isQueueWithdrawLoading}
              >
                {isQueueWithdrawLoading ? (
                  <ActivityIndicator color="black" />
                ) : (
                  <View className="flex-row items-center gap-2">
                    <Image
                      source={require('@/assets/images/key.png')}
                      tintColor="#18181b"
                      className="h-6 w-6"
                      contentFit="contain"
                    />
                    <Text className="text-base font-bold" style={{ color: '#18181b' }}>
                      Withdraw
                    </Text>
                  </View>
                )}
              </Button>
            </View>
          ) : isUsdVault ? (
            <>
              {/* Step 1: Bridge to the withdraw chain */}
              <View className="px-5 py-6 md:p-5">
                <View className="mb-4 flex-row items-center gap-2">
                  <View className="h-[22px] w-[22px] items-center justify-center rounded-full bg-muted-foreground/20">
                    <Text className="text-base font-medium text-muted-foreground">1</Text>
                  </View>
                  <View className="flex-1 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <RenderTokenIcon
                        tokenIcon={getTokenIcon({
                          tokenSymbol: 'soUSD',
                          size: 22,
                        })}
                        size={22}
                      />
                      <Text className="text-base font-bold text-white">
                        Bridge to {withdrawChain.name}
                      </Text>
                    </View>
                    <Text className="text-base font-medium text-muted-foreground">~2 min</Text>
                  </View>
                </View>
                <Button
                  variant="brand"
                  className={cn(
                    'h-[48px] rounded-[12px]',
                    activeStep !== 1 && 'bg-white/10',
                    activeStep !== 1
                      ? 'web:disabled:hover:bg-white/10'
                      : 'web:disabled:hover:bg-brand',
                  )}
                  onPress={handleSubmit(onBridgeSubmit)}
                  disabled={activeStep !== 1 || isWithdrawFormDisabled() || isBridgeLoading}
                >
                  {isBridgeLoading ? (
                    <ActivityIndicator color="black" />
                  ) : (
                    <View className="flex-row items-center gap-2">
                      <Image
                        source={require('@/assets/images/key.png')}
                        tintColor={activeStep !== 1 ? 'rgba(255, 255, 255, 0.5)' : '#18181b'}
                        className="h-6 w-6"
                        contentFit="contain"
                      />
                      <Text
                        className="text-base font-bold"
                        style={{ color: activeStep !== 1 ? 'rgba(255, 255, 255, 0.5)' : '#18181b' }}
                      >
                        Bridge
                      </Text>
                    </View>
                  )}
                </Button>
              </View>
              {/* Divider */}
              <View className="border-b border-border/40" />
              {/* Step 2: Swap to USDC */}
              <View className="px-5 py-6 md:p-5">
                <View className="mb-4 flex-row items-center gap-2">
                  <View className="h-[22px] w-[22px] items-center justify-center rounded-full bg-muted-foreground/20">
                    <Text className="text-base font-medium text-muted-foreground">2</Text>
                  </View>
                  <View className="flex-1 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <RenderTokenIcon
                        tokenIcon={getTokenIcon({
                          tokenSymbol: 'USDC',
                          size: 22,
                        })}
                        size={22}
                      />
                      <Text className="text-base font-bold text-white">Withdraw to USDC</Text>
                    </View>
                    <Text className="text-base font-medium text-muted-foreground">Up to 24H</Text>
                  </View>
                </View>
                <Button
                  variant="brand"
                  className={cn(
                    'h-[48px] rounded-[12px]',
                    activeStep !== 2 && 'bg-white/10',
                    activeStep !== 2
                      ? 'web:disabled:hover:bg-white/10'
                      : 'web:disabled:hover:bg-brand',
                  )}
                  onPress={
                    isOnWithdrawChain && !hasPendingSession
                      ? handleSubmit(onSwapSubmit)
                      : () => onSwapSubmit({ amount: watchedAmount })
                  }
                  disabled={
                    activeStep !== 2 ||
                    !watchedAmount ||
                    isWithdrawLoading ||
                    isSessionChainUnavailable ||
                    // Submitting before the approval check settles is what
                    // skipped the approve leg and reverted the withdrawal.
                    isAllowanceLoading ||
                    (isOnWithdrawChain && !hasPendingSession && !isBridgeValid)
                  }
                >
                  {isWithdrawLoading ? (
                    <ActivityIndicator color="black" />
                  ) : (
                    <View className="flex-row items-center gap-2">
                      <Image
                        source={require('@/assets/images/key.png')}
                        tintColor={activeStep !== 2 ? 'rgba(255, 255, 255, 0.5)' : '#18181b'}
                        className="h-6 w-6"
                        contentFit="contain"
                      />
                      <Text
                        className="text-base font-bold"
                        style={{ color: activeStep !== 2 ? 'rgba(255, 255, 255, 0.5)' : '#18181b' }}
                      >
                        Withdraw
                      </Text>
                    </View>
                  )}
                </Button>
              </View>
            </>
          ) : isSoEthOnBaseUnavailable ? (
            <View className="px-5 py-6 md:p-5">
              <Text className="text-base text-muted-foreground">
                Withdrawing soETH held on Base isn&apos;t available in this version of the app.
              </Text>
            </View>
          ) : isEthVault ? (
            <>
              {/* Step 1: Bridge soETH to Ethereum */}
              <View className="px-5 py-6 md:p-5">
                <View className="mb-4 flex-row items-center gap-2">
                  <View className="h-[22px] w-[22px] items-center justify-center rounded-full bg-muted-foreground/20">
                    <Text className="text-base font-medium text-muted-foreground">1</Text>
                  </View>
                  <View className="flex-1 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <RenderTokenIcon
                        tokenIcon={getTokenIcon({
                          tokenSymbol: 'soETH',
                          size: 22,
                        })}
                        size={22}
                      />
                      <Text className="text-base font-bold text-white">Bridge to Ethereum</Text>
                    </View>
                    <Text className="text-base font-medium text-muted-foreground">~2 min</Text>
                  </View>
                </View>
                {isSoEthOnBase && activeStep === 1 && (
                  <Text className="-mt-2 mb-4 text-sm text-muted-foreground">
                    Bridge fee is paid in ETH on Base from your wallet
                  </Text>
                )}
                <Button
                  variant="brand"
                  className={cn(
                    'h-[48px] rounded-[12px]',
                    activeStep !== 1 && 'bg-white/10',
                    activeStep !== 1
                      ? 'web:disabled:hover:bg-white/10'
                      : 'web:disabled:hover:bg-brand',
                  )}
                  onPress={handleSubmit(onBridgeSoEthSubmit)}
                  disabled={activeStep !== 1 || isWithdrawFormDisabled() || isBridgeSoEthLoading}
                >
                  {isBridgeSoEthLoading ? (
                    <ActivityIndicator color="black" />
                  ) : (
                    <View className="flex-row items-center gap-2">
                      <Image
                        source={require('@/assets/images/key.png')}
                        tintColor={activeStep !== 1 ? 'rgba(255, 255, 255, 0.5)' : '#18181b'}
                        className="h-6 w-6"
                        contentFit="contain"
                      />
                      <Text
                        className="text-base font-bold"
                        style={{ color: activeStep !== 1 ? 'rgba(255, 255, 255, 0.5)' : '#18181b' }}
                      >
                        Bridge
                      </Text>
                    </View>
                  )}
                </Button>
              </View>
              {/* Divider */}
              <View className="border-b border-border/40" />
              {/* Step 2: Withdraw to WETH */}
              <View className="px-5 py-6 md:p-5">
                <View className="mb-4 flex-row items-center gap-2">
                  <View className="h-[22px] w-[22px] items-center justify-center rounded-full bg-muted-foreground/20">
                    <Text className="text-base font-medium text-muted-foreground">2</Text>
                  </View>
                  <View className="flex-1 flex-row items-center justify-between">
                    <View className="flex-row items-center gap-2">
                      <RenderTokenIcon
                        tokenIcon={getTokenIcon({
                          tokenSymbol: 'WETH',
                          size: 22,
                        })}
                        size={22}
                      />
                      <Text className="text-base font-bold text-white">Withdraw to WETH</Text>
                    </View>
                    <Text className="text-base font-medium text-muted-foreground">Up to 24H</Text>
                  </View>
                </View>
                <Button
                  variant="brand"
                  className={cn(
                    'h-[48px] rounded-[12px]',
                    activeStep !== 2 && 'bg-white/10',
                    activeStep !== 2
                      ? 'web:disabled:hover:bg-white/10'
                      : 'web:disabled:hover:bg-brand',
                  )}
                  onPress={
                    isOnEthereum && !hasPendingSession
                      ? handleSubmit(onWithdrawSoEthSubmit)
                      : () => onWithdrawSoEthSubmit({ amount: watchedAmount })
                  }
                  disabled={
                    activeStep !== 2 ||
                    !watchedAmount ||
                    isWithdrawSoEthLoading ||
                    (isOnEthereum && !hasPendingSession && !isBridgeValid)
                  }
                >
                  {isWithdrawSoEthLoading ? (
                    <ActivityIndicator color="black" />
                  ) : (
                    <View className="flex-row items-center gap-2">
                      <Image
                        source={require('@/assets/images/key.png')}
                        tintColor={activeStep !== 2 ? 'rgba(255, 255, 255, 0.5)' : '#18181b'}
                        className="h-6 w-6"
                        contentFit="contain"
                      />
                      <Text
                        className="text-base font-bold"
                        style={{ color: activeStep !== 2 ? 'rgba(255, 255, 255, 0.5)' : '#18181b' }}
                      >
                        Withdraw
                      </Text>
                    </View>
                  )}
                </Button>
              </View>
            </>
          ) : null}
        </TokenDetails>
        <View className="mt-2 flex-row items-center justify-center gap-2 pb-16">
          <NeedHelp />
        </View>
      </View>
    </Pressable>
  );
};

export default RegularWithdrawForm;
