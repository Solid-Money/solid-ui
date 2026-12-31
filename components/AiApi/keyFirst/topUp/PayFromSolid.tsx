import { useState } from 'react';
import { Pressable } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { type Address, erc20Abi, formatUnits, parseUnits } from 'viem';
import { base } from 'viem/chains';

import LoginKeyIcon from '@/assets/images/login_key_icon';
import { formatAiApiUsd } from '@/components/AiApi/aiApiFormat';
import { Problem, Submit } from '@/components/AiApi/AiKeySheets';
import { firstTopUpBonusOn } from '@/components/AiApi/keyFirst/FirstTopUpBonus';
import { startAiKeyDeposit } from '@/components/AiApi/keyFirst/useAiKeyDeposits';
import { Text } from '@/components/ui/text';
import { loginErrorMessage } from '@/constants/errors';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import useSend from '@/hooks/useSend';
import useUser from '@/hooks/useUser';
import { track } from '@/lib/analytics';
import { type AiFirstTopUpBonus, aiKeyErrorMessage, fetchAiCryptoAddress } from '@/lib/api/ai-key';
import { ADDRESSES } from '@/lib/config';
import { UserOperationRevertedError } from '@/lib/execute';
import { TokenType, TransactionType } from '@/lib/types';
import { publicClient } from '@/lib/wagmi';
import { useUserStore } from '@/store/useUserStore';

import { type SentPayment } from './PayWithCrypto';
import { InfoCard, InfoRow, StepTitle } from './TopUpParts';

const USDC_DECIMALS = 6;
/** What is paid with: rhino.fi's names for USDC on Base. */
const FROM = { chain: 'BASE', symbol: 'USDC' };

/** An amount in dollars, in USDC's own units. */
export const usdcOf = (amountUsd: number) => parseUnits(amountUsd.toFixed(2), USDC_DECIMALS);
export const formatUsdc = (units: bigint) =>
  formatAiApiUsd(Number(formatUnits(units, USDC_DECIMALS)));

/** USDC on Base of the Solid user signed in here; null when nobody is. */
export const useSolidUsdc = (enabled: boolean) => {
  const user = useUserStore(state => state.users.find(({ selected }) => selected));
  const safeAddress = user?.safeAddress;
  const { data, isError, refetch } = useQuery({
    queryKey: ['ai-key-solid-usdc', safeAddress],
    enabled: enabled && !!safeAddress,
    staleTime: 15_000,
    queryFn: () =>
      publicClient(base.id).readContract({
        address: ADDRESSES.base.usdc,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [safeAddress as Address],
      }),
  });
  return {
    signedIn: !!safeAddress,
    /** In USDC's own units. Undefined until it is read. */
    balance: data,
    unread: isError && data === undefined,
    onRead: () => void refetch(),
  };
};

/** The page that is open, to come back to: without what Stripe said on its way back. */
const thisPage = () => {
  const { pathname, search } = window.location;
  const query = new URLSearchParams(search);
  query.delete('credits');
  query.delete('topUp');
  const rest = query.toString();
  return rest ? `${pathname}?${rest}` : pathname;
};

/**
 * Logging in to Solid stores the user, which mounts the whole app anew, popup
 * included. So where it was is kept here, outside React, to open there again.
 */
let returning: { amountUsd: number } | null = null;
export const solidLoginReturn = () => returning;
export const forgetSolidLogin = () => {
  returning = null;
};

const LogIn = ({ amountUsd, onBack }: { amountUsd: number; onBack: () => void }) => {
  const { handleLogin } = useUser();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const logIn = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    const { setRedirectFrom } = useUserStore.getState();
    // Login ends by going somewhere: to the page that is open already.
    setRedirectFrom(thisPage());
    returning = { amountUsd };
    try {
      await handleLogin();
    } catch (error) {
      // A later login, from anywhere else, must not end up here.
      setRedirectFrom(null);
      forgetSolidLogin();
      setProblem(loginErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <StepTitle title="Pay from Solid balance" onBack={busy ? undefined : onBack}>
        Log in to Solid to pay with the USDC in your account.
      </StepTitle>
      <Problem>{problem}</Problem>
      <Submit
        label="Log in with passkey"
        icon={<LoginKeyIcon color="#000" />}
        busy={busy}
        disabled={false}
        onPress={() => void logIn()}
      />
    </>
  );
};

const Confirm = ({
  secret,
  amountUsd,
  offer,
  balance,
  unread,
  onRead,
  onSent,
  onBack,
}: {
  secret: string;
  amountUsd: number;
  /** The first top-up bonus, while this account can have it. */
  offer: AiFirstTopUpBonus | null;
  balance: bigint | undefined;
  /** The balance couldn't be read, and `onRead` tries again. */
  unread: boolean;
  onRead: () => void;
  onSent: (payment: SentPayment, before: string[]) => void;
  onBack: () => void;
}) => {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { send, totpModal } = useSend({
    tokenAddress: ADDRESSES.base.usdc,
    tokenDecimals: USDC_DECIMALS,
    tokenSymbol: 'USDC',
    chainId: base.id,
    tokenType: TokenType.ERC20,
  });
  const amount = amountUsd.toFixed(2);
  const bonusUsd = firstTopUpBonusOn(offer, amountUsd);
  const enough = balance !== undefined && balance >= usdcOf(amountUsd);

  const pay = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    /** Whether the payment left, or may have, whatever happens next. */
    let left: 'no' | 'maybe' | 'yes' = 'no';
    let before: string[] = [];
    const payment = { amount, symbol: 'USDC', networkName: 'Base' };
    try {
      const [target, known] = await Promise.all([
        fetchAiCryptoAddress(secret, FROM),
        startAiKeyDeposit(secret),
      ]);
      before = known;
      await send(
        amount,
        target.address as Address,
        {
          type: TransactionType.SEND,
          title: 'Solid AI top up',
          shortTitle: 'Solid AI top up',
          description: `Top up your Solid AI balance with ${amount} USDC`,
        },
        {
          onBeforeBroadcast: () => {
            left = 'maybe';
          },
          onUserOpHash: () => {
            left = 'yes';
          },
        },
      );
      track(TRACKING_EVENTS.AI_KEY_CRYPTO_SENT, { method: 'solid', amount_usd: amountUsd });
      onSent(payment, before);
    } catch (error) {
      const reached = left as 'no' | 'maybe' | 'yes';
      const reverted = error instanceof UserOperationRevertedError;
      // Sent, but its receipt didn't come: paying again would pay twice.
      if (reached === 'yes' && !reverted) return onSent(payment, before);
      if (/cancelled/i.test(String(error))) {
        setProblem('You cancelled the payment. Nothing was sent.');
      } else if (reached === 'maybe') {
        setProblem(
          'We couldn’t confirm that your payment was sent. Check Activity in Solid before you try again, so you don’t pay twice.',
        );
      } else if (error instanceof Response) setProblem(await aiKeyErrorMessage(error));
      else setProblem('We couldn’t send the payment. Nothing was sent. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  let hint = 'You’ll confirm with your Solid passkey.';
  if (balance !== undefined && !enough) {
    hint = `You have ${formatUsdc(balance)} in USDC on Base. Go back and pay another way, or add USDC in Solid first.`;
  }
  return (
    <>
      <StepTitle title="Pay from Solid balance" onBack={busy ? undefined : onBack} />
      <InfoCard>
        <InfoRow label="You pay" value={`${amount} USDC`} />
        {bonusUsd ? (
          <InfoRow green label="First top-up bonus" value={`+${formatAiApiUsd(bonusUsd)}`} />
        ) : null}
        <InfoRow
          label="Added to AI balance"
          value={`About ${formatAiApiUsd(amountUsd + bonusUsd)}`}
        />
        <InfoRow
          label="Left in Solid"
          value={enough ? formatUsdc(balance - usdcOf(amountUsd)) : '—'}
        />
      </InfoCard>
      <Problem>{problem ?? (unread ? 'We couldn’t read your Solid balance.' : null)}</Problem>
      <Submit
        label={`Pay ${amount} USDC`}
        busy={busy}
        disabled={!enough}
        onPress={() => void pay()}
      />
      {unread ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRead}
          hitSlop={8}
          className="self-center active:opacity-70"
        >
          <Text className="text-[14px] font-semibold text-white/80">Try again</Text>
        </Pressable>
      ) : (
        <Text className="text-center text-[13px] leading-[18px] text-white/50">{hint}</Text>
      )}
      {totpModal}
    </>
  );
};

/** USDC on Base from the user's own Solid account, confirmed with their passkey. */
const PayFromSolid = ({
  signedIn,
  ...props
}: Parameters<typeof Confirm>[0] & { signedIn: boolean }) =>
  signedIn ? <Confirm {...props} /> : <LogIn amountUsd={props.amountUsd} onBack={props.onBack} />;

export default PayFromSolid;
