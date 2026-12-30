import { useState } from 'react';
import { Pressable } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { type Address, encodeFunctionData, erc20Abi, formatUnits, parseUnits } from 'viem';

import { Problem, Submit } from '@/components/AiApi/AiKeySheets';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';
import { type AiCryptoAddress } from '@/lib/api/ai-key';
import { getChain } from '@/lib/thirdweb';
import { eclipseAddress } from '@/lib/utils';
import { publicClient } from '@/lib/wagmi';

import { type SentPayment, useCoinAmount } from './PayWithCrypto';
import { InfoCard, InfoRow, StepTitle } from './TopUpParts';

import type { Wallet } from 'thirdweb/wallets';

const isRefusal = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === 4001 ||
  /user (rejected|denied|cancell?ed)|rejected by user/i.test(
    String((error as Error | null)?.message ?? error),
  );

/** To read, not to pay with: cut after the first digits that say something, never rounded up. */
const readable = (units: bigint, decimals: number) => {
  const [whole, part = ''] = formatUnits(units, decimals).split('.');
  const cut = part.slice(0, Math.max(5, part.search(/[1-9]/) + 2)).replace(/0+$/, '');
  return cut ? `${whole}.${cut}` : whole;
};

/** The coin's decimals on this network (USDC has 18 on BNB Chain) and what the wallet holds. */
const useWalletBalance = ({ chainId, tokenAddress }: AiCryptoAddress, owner: string | undefined) =>
  useQuery({
    queryKey: ['ai-key-wallet-balance', chainId, tokenAddress, owner],
    enabled: !!owner && chainId !== null,
    staleTime: 15_000,
    retry: 1,
    queryFn: async () => {
      const network = publicClient(chainId!);
      if (!tokenAddress) {
        return { decimals: 18, balance: await network.getBalance({ address: owner as Address }) };
      }
      const token = { address: tokenAddress as Address, abi: erc20Abi } as const;
      const [decimals, balance] = await Promise.all([
        network.readContract({ ...token, functionName: 'decimals' }),
        network.readContract({ ...token, functionName: 'balanceOf', args: [owner as Address] }),
      ]);
      return { decimals, balance };
    },
  });

/** Send the payment from a wallet connected to the page, such as MetaMask. */
const PayFromWallet = ({
  wallet,
  target,
  amountUsd,
  onSent,
  onAnother,
  onBack,
}: {
  wallet: Wallet;
  target: AiCryptoAddress;
  amountUsd: number;
  onSent: (payment: SentPayment) => void;
  onAnother: () => void;
  onBack: () => void;
}) => {
  const { address, symbol, networkName, tokenAddress, chainId } = target;
  const account = wallet.getAccount();
  const amount = useCoinAmount(symbol, amountUsd);
  const { data: held, error: unread, refetch } = useWalletBalance(target, account?.address);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const enough =
    held && amount !== null ? held.balance >= parseUnits(amount, held.decimals) : undefined;
  const pay = async () => {
    if (busy || !held || amount === null || chainId === null) return;
    setBusy(true);
    setProblem(null);
    /** Whether the wallet was asked to send, after which it may have. */
    let asked = false;
    try {
      const value = parseUnits(amount, held.decimals);
      const chain = getChain(chainId);
      if (!chain) throw new Error(`Chain ${chainId} is not set up for wallets`);
      if (wallet.getChain()?.id !== chainId) await wallet.switchChain(chain);
      // Another one, for some wallets, once they are on another network.
      const from = wallet.getAccount();
      if (!from) throw new Error('The wallet was disconnected');
      asked = true;
      await from.sendTransaction(
        tokenAddress
          ? {
              chainId,
              to: tokenAddress as Address,
              data: encodeFunctionData({
                abi: erc20Abi,
                functionName: 'transfer',
                args: [address as Address, value],
              }),
            }
          : { chainId, to: address as Address, value },
      );
      track(TRACKING_EVENTS.AI_KEY_CRYPTO_SENT, { method: 'wallet', amount_usd: amountUsd });
      onSent({ amount, symbol, networkName });
    } catch (error) {
      let message = `We couldn’t switch your wallet to ${networkName}. Nothing was sent.`;
      if (isRefusal(error)) message = 'You cancelled in your wallet. Nothing was sent.';
      else if (asked) {
        message =
          'Your wallet didn’t confirm the payment. Check it before you try again, so you don’t pay twice.';
      }
      setProblem(message);
    } finally {
      setBusy(false);
    }
  };

  let status = problem;
  if (!status && !account) status = 'This wallet is no longer connected.';
  else if (!status && held && enough === false) {
    status = `This wallet has ${readable(held.balance, held.decimals)} ${symbol} on ${networkName}, which isn’t enough.`;
  } else if (!status && unread) status = 'We couldn’t read this wallet’s balance.';

  let label = amount ? `Pay ${amount} ${symbol}` : 'Pay';
  if (busy) label = 'Confirm in your wallet';
  return (
    <>
      <StepTitle title="Pay from your wallet" onBack={busy ? undefined : onBack} />
      <InfoCard>
        <InfoRow label="From" value={account ? eclipseAddress(account.address) : '—'} />
        <InfoRow label="You pay" value={amount ? `${amount} ${symbol}` : '—'} />
        <InfoRow label="Network" value={networkName} />
      </InfoCard>
      <Problem>{status}</Problem>
      <Submit label={label} busy={busy} disabled={!enough} onPress={() => void pay()} />
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => (unread ? void refetch() : onAnother())}
        hitSlop={8}
        className="self-center active:opacity-70"
        style={{ opacity: busy ? 0.4 : 1 }}
      >
        <Text className="text-[14px] font-semibold text-white/80">
          {unread ? 'Try again' : 'Use another wallet'}
        </Text>
      </Pressable>
    </>
  );
};

export default PayFromWallet;
