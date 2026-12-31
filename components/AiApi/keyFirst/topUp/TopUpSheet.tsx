import { type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import { leaveFor, Sheet, Submit, useAction, useAmount } from '@/components/AiApi/AiKeySheets';
import {
  isDepositOver,
  startAiKeyDeposit,
  useAiKeyDeposits,
} from '@/components/AiApi/keyFirst/useAiKeyDeposits';
import { useAiKeyOverview } from '@/components/AiApi/keyFirst/useAiKeyOverview';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCashAppDepositAvailability } from '@/hooks/useCashAppDepositAvailability';
import { forgetAiKeyTopUp, markAiKeyDeposit, markAiKeyTopUp } from '@/lib/aiKeyBrowser';
import { track } from '@/lib/analytics';
import {
  addAiKeyCredits,
  type AiCryptoAddress,
  type AiKeyPayMethods,
  AiKeyProblem,
  fetchAiCryptoAddress,
  fetchAiKeyOverview,
} from '@/lib/api/ai-key';
import { lazyWithRetry } from '@/lib/lazyWithRetry';

import PayFromSolid, { forgetSolidLogin, solidLoginReturn, useSolidUsdc } from './PayFromSolid';
import PayWithCashApp from './PayWithCashApp';
import {
  PaymentProgress,
  PickCoin,
  SendCrypto,
  type SentPayment,
  useAiCryptoCoins,
} from './PayWithCrypto';
import PickMethod, { type TopUpMethod } from './PickMethod';
import { StepSlide, StepTitle } from './TopUpParts';

import type { Wallet } from 'thirdweb/wallets';

// Both bring in thirdweb, which nobody else on these pages needs.
const ChooseWallet = lazyWithRetry(() => import('./ChooseWallet'));
const PayFromWallet = lazyWithRetry(() => import('./PayFromWallet'));

const PAGE = 'ai-api-3';
const DEFAULT_TOP_UP_USD = 10;

type Step = 'method' | 'coin' | 'send' | 'wallet' | 'solid' | 'cash-app' | 'progress';

const Loading = () => (
  <View className="h-[180px] items-center justify-center">
    <ActivityIndicator color={AI_API_BRAND} />
  </View>
);

/**
 * Topping up the balance. Every way but the card is a payment to the account's
 * own address, and ends on the same step: watching it arrive.
 */
const TopUpSheet = ({
  isOpen,
  onClose,
  secret,
  optionsUsd,
  methods: offered,
}: {
  isOpen: boolean;
  onClose: () => void;
  secret: string;
  optionsUsd: number[];
  methods: AiKeyPayMethods;
}) => {
  const { data: overview } = useAiKeyOverview(secret);
  const email = overview?.email ?? null;
  const offer = overview?.firstTopUpBonus ?? null;
  const cashApp = useCashAppDepositAvailability();
  const solid = useSolidUsdc(isOpen && offered.crypto);
  const coins = useAiCryptoCoins(isOpen && offered.crypto);

  const methods: TopUpMethod[] = [];
  if (offered.card) methods.push('card');
  if (offered.crypto) methods.push('crypto', 'solid');
  if (offered.cashApp && cashApp.isAvailable) methods.push('cash-app');

  // Logging in to Solid mounts the app anew, with this popup in it.
  const [{ step, back }, setPlace] = useState<{ step: Step; back: boolean }>(() => ({
    step: solidLoginReturn() ? 'solid' : 'method',
    back: false,
  }));
  // Kept from the first render: moving on to another step forgets the login.
  const [returnedUsd] = useState(() => solidLoginReturn()?.amountUsd);
  // With a bonus to be had, the least that earns it.
  const earnsUsd = offer ? optionsUsd.find(option => option >= offer.minimumUsd) : undefined;
  const [amountUsd, setAmountUsd] = useAmount(
    optionsUsd,
    returnedUsd ?? earnsUsd ?? DEFAULT_TOP_UP_USD,
  );
  const [picked, setPicked] = useState<TopUpMethod | null>(step === 'solid' ? 'solid' : null);
  const method = picked && methods.includes(picked) ? picked : methods[0];

  const [symbol, setSymbol] = useState<string | null>(null);
  const [chain, setChain] = useState<string | null>(null);
  const coin = coins.data?.find(item => item.symbol === symbol) ?? coins.data?.[0];
  const networks = coin?.networks.filter(({ minimumUsd }) => minimumUsd <= amountUsd) ?? [];
  const network = networks.find(item => item.chain === chain) ?? networks[0];

  const [target, setTarget] = useState<AiCryptoAddress | null>(null);
  const [sent, setSent] = useState<SentPayment | null>(null);
  /** The payments there were already, once another is awaited. */
  const [before, setBefore] = useState<string[] | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [choosing, setChoosing] = useState<{ another: boolean } | null>(null);

  // Counts the steps left behind, so that an answer which comes after the user
  // went back, or closed the popup, doesn't take them anywhere.
  const turn = useRef(0);
  useEffect(() => () => void (turn.current += 1), []);
  const go = useCallback((next: Step, isBack = false) => {
    turn.current += 1;
    forgetSolidLogin();
    setPlace({ step: next, back: isBack });
  }, []);

  const awaiting = isOpen && (step === 'send' || step === 'cash-app' || step === 'progress');
  const { deposits } = useAiKeyDeposits(secret, awaiting);
  const deposit = before ? (deposits.find(({ id }) => !before.includes(id)) ?? null) : null;
  // Paid from somewhere else: this step has nothing more to say.
  const found = !!deposit && (step === 'send' || step === 'cash-app');
  useEffect(() => {
    if (found) go('progress');
  }, [found, go]);

  const card = useAction(async () => {
    const started = turn.current;
    // Read now, not when the popup opened: it is how the payment is told apart
    // from the ones before it on the way back.
    const { purchasedUsd, bonusUsd } = await fetchAiKeyOverview(secret);
    if (turn.current !== started) return;
    if (!markAiKeyTopUp({ purchasedUsd, amountUsd, bonusUsd })) {
      forgetAiKeyTopUp();
      throw new AiKeyProblem(
        'Your browser is blocking storage, so your key would be gone when you come back from Stripe. You weren’t charged. Allow storage for this site or try another browser.',
      );
    }
    const { url } = await addAiKeyCredits(secret, amountUsd, PAGE);
    if (turn.current !== started) return;
    track(TRACKING_EVENTS.AI_KEY_CHECKOUT_OPENED, {
      amount_usd: amountUsd,
      new_key: purchasedUsd === 0,
    });
    return leaveFor(url);
  });
  const show = useAction(async (input: { chain: string; symbol: string }) => {
    const started = turn.current;
    const [address, known] = await Promise.all([
      fetchAiCryptoAddress(secret, input),
      startAiKeyDeposit(secret),
    ]);
    if (turn.current !== started) return;
    track(TRACKING_EVENTS.AI_KEY_CRYPTO_ADDRESS_SHOWN, { ...input, amount_usd: amountUsd });
    setTarget(address);
    setSent(null);
    setBefore(known);
    go('send');
  });

  const open = (next: TopUpMethod) => {
    // From here on it is what they are paying, even if the bonus goes meanwhile.
    setAmountUsd(amountUsd);
    if (next === 'card') return card.mutate(undefined);
    card.clear();
    show.clear();
    go(next === 'crypto' ? 'coin' : next);
  };
  const pick = (next: TopUpMethod) => {
    track(TRACKING_EVENTS.AI_KEY_PAY_METHOD_PICKED, { method: next, amount_usd: amountUsd });
    setPicked(next);
    // The card is paid with on the button; the others have more to ask.
    if (next !== 'card') open(next);
  };
  const close = () => {
    turn.current += 1;
    forgetSolidLogin();
    // Told here how it ended: the page has no need to tell it again.
    if (step === 'progress' && deposit && isDepositOver(deposit)) {
      markAiKeyDeposit('seen', deposit.id);
    }
    onClose();
  };
  const chosen = useCallback(
    (next: Wallet | null) => {
      setChoosing(null);
      if (!next) return;
      setWallet(next);
      go('wallet');
    },
    [go],
  );
  const paid = (payment: SentPayment, known?: string[]) => {
    setSent(payment);
    // From the Solid balance, which starts from no address on the screen.
    if (known) {
      setTarget(null);
      setBefore(known);
    }
    go('progress');
  };

  let body: ReactNode;
  if (!method || !optionsUsd.length) {
    body = (
      <>
        <StepTitle title="Top up">
          Topping up is unavailable right now. Please try again later.
        </StepTitle>
        <Submit secondary label="Close" busy={false} disabled={false} onPress={close} />
      </>
    );
  } else if (step === 'coin') {
    body = (
      <PickCoin
        coins={coins.data}
        loading={coins.isFetching && !coins.data}
        coin={coin}
        network={network}
        amountUsd={amountUsd}
        offer={offer}
        busy={show.isPending}
        problem={show.message}
        onCoin={next => {
          show.clear();
          setSymbol(next);
        }}
        onNetwork={next => {
          show.clear();
          setChain(next);
        }}
        onShow={() => {
          if (coin && network) show.mutate({ chain: network.chain, symbol: coin.symbol });
        }}
        onRetry={() => void coins.refetch()}
        onBack={() => go('method', true)}
      />
    );
  } else if (step === 'send' && target) {
    body = (
      <SendCrypto
        target={target}
        amountUsd={amountUsd}
        offer={offer}
        onWallet={
          Platform.OS === 'web' && target.chainId !== null
            ? () => (wallet?.getAccount() ? go('wallet') : setChoosing({ another: false }))
            : null
        }
        onBack={() => go('coin', true)}
      />
    );
  } else if (step === 'wallet' && target && wallet) {
    body = (
      <Suspense fallback={<Loading />}>
        <PayFromWallet
          key={wallet.getAccount()?.address}
          wallet={wallet}
          target={target}
          amountUsd={amountUsd}
          onSent={paid}
          onAnother={() => setChoosing({ another: true })}
          onBack={() => go('send', true)}
        />
      </Suspense>
    );
  } else if (step === 'solid') {
    body = (
      <PayFromSolid
        {...solid}
        secret={secret}
        amountUsd={amountUsd}
        offer={offer}
        onSent={paid}
        onBack={() => go('method', true)}
      />
    );
  } else if (step === 'cash-app') {
    body = (
      <PayWithCashApp
        secret={secret}
        amountUsd={amountUsd}
        countryCode={cashApp.countryCode ?? 'US'}
        onStarted={known => {
          setTarget(null);
          setSent(null);
          setBefore(known);
        }}
        onBack={() => go('method', true)}
      />
    );
  } else if (step === 'progress') {
    body = (
      <PaymentProgress
        sent={sent}
        deposit={deposit}
        offer={offer}
        chain={target?.chain ?? ''}
        email={email}
        onClose={close}
      />
    );
  } else {
    body = (
      <PickMethod
        methods={methods}
        method={method}
        optionsUsd={optionsUsd}
        amountUsd={amountUsd}
        offer={offer}
        minimumUsd={overview?.minimumUsd ?? 0}
        email={email}
        solid={solid}
        busy={card.isPending}
        problem={card.message}
        onAmount={setAmountUsd}
        onMethod={pick}
        onContinue={() => open(method)}
      />
    );
  }

  return (
    <>
      <Sheet
        roomy
        title="Top up"
        contentKey="ai-key-top-up"
        maxWidth={460}
        // Out of the way of the list of wallets: see ChooseWallet.
        isOpen={isOpen && !choosing}
        onOpenChange={next => {
          if (!next) close();
        }}
      >
        <StepSlide name={step} back={back}>
          {body}
        </StepSlide>
      </Sheet>
      {isOpen && choosing ? (
        <Suspense fallback={null}>
          <ChooseWallet another={choosing.another} onDone={chosen} />
        </Suspense>
      ) : null}
    </>
  );
};

export default TopUpSheet;
