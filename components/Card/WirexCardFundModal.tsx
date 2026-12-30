import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { Address } from 'viem';
import { fuse } from 'viem/chains';

import { BuyCryptoFlowContent } from '@/components/BuyCrypto/Transfi/BuyCryptoFlow';
import CardFundDepositAddress from '@/components/Card/CardFund/CardFundDepositAddress';
import CardFundNetworks from '@/components/Card/CardFund/CardFundNetworks';
import CardFundOptions from '@/components/Card/CardFund/CardFundOptions';
import {
  CARD_FUND_DESTINATION_TYPE,
  CARD_FUND_MOVE_COPY,
  getCardFundRhinoDestination,
  getCardFundTokenIcon,
  WIREX_CARD_FUND_SECTIONS,
  WIREX_CARD_FUND_TOKENS,
} from '@/components/Card/CardFund/constants';
import {
  useMovableHoldings,
  WirexMoveAmount,
  WirexMoveHoldings,
} from '@/components/Card/CardFund/WirexMoveFromWallet';
import RhinoDepositAddress from '@/components/DepositOption/RhinoDeposit/RhinoDepositAddress';
import ResponsiveModal, { ModalState } from '@/components/ResponsiveModal';
import { WalletTopUpFlowContent } from '@/components/WalletTopUp/WalletTopUpFlow';
import WalletTopUpProbe from '@/components/WalletTopUp/WalletTopUpProbe';
import { USDC_STARGATE } from '@/constants/addresses';
import { SWAP_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useBuyCryptoEntry } from '@/hooks/useBuyCryptoEntry';
import { useWalletTopUpEntry } from '@/hooks/useCanWalletTopUp';
import { useCardProvider } from '@/hooks/useCardProvider';
import { useOfferedRhinoDepositAssets } from '@/hooks/useRhinoDepositAssets';
import { track } from '@/lib/analytics';
import { createDirectDepositSession } from '@/lib/api';
import {
  getBuyCryptoBackTarget,
  getBuyCryptoTitle,
  getEmbeddedBuyCryptoTarget,
} from '@/lib/buyCryptoFlow';
import { isOfferedRhinoRow, resolveRhinoRow, RhinoDepositSelection } from '@/lib/rhinoDeposit';
import { CardProvider, DepositModal } from '@/lib/types';
import { SwapField } from '@/lib/types/swap-field';
import { withRefreshToken } from '@/lib/utils';
import { MovableHolding, SwappableHolding } from '@/lib/utils/cardFundMove';
import {
  canGoBackFromWalletTopUp,
  getEmbeddedWalletTopUpTarget,
  getWalletTopUpBackTarget,
  getWalletTopUpTitle,
  isWalletTopUpRegionModal,
} from '@/lib/walletTopUp';
import { useSwapState } from '@/store/swapStore';
import { useTransfiStore } from '@/store/useTransfiStore';
import { useWalletTopUpStore } from '@/store/useWalletTopUpStore';

type Step = 'options' | 'networks' | 'address' | 'moveHoldings' | 'moveAmount';

const CLOSE_STATE: ModalState = { name: 'close', number: -1 };

const MODAL_STATES: Record<Step, ModalState> = {
  options: { name: 'options', number: 0 },
  networks: { name: 'networks', number: 1 },
  address: { name: 'address', number: 2 },
  // A parallel branch off `options`, numbered alongside the deposit steps it
  // never interleaves with: what the numbers drive is the slide direction, and
  // both branches only ever move one step further from, or back towards, options.
  moveHoldings: { name: 'moveHoldings', number: 1 },
  moveAmount: { name: 'moveAmount', number: 2 },
};

/** Which step "back" returns to, for the steps that are not the first. */
const BACK_STEP: Partial<Record<Step, Step>> = {
  networks: 'options',
  address: 'networks',
  moveHoldings: 'options',
  moveAmount: 'moveHoldings',
};

const TITLE_ICON_STYLE = { width: 24, height: 24, borderRadius: 12 };

export interface WirexCardFundModalProps {
  /** Omit (or pass null) when driving the modal with isOpen/onOpenChange. */
  trigger?: React.ReactNode;
  /** Controlled mode: when provided, the modal no longer owns its open state. */
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Dollars to start "Move from wallet" at, when the flow was opened to cover a known gap — the
   * declined receipt passes the shortfall, rounded up. The one step that takes an amount; every
   * other option is an address, which has no amount to fill.
   */
  suggestedAmountUsd?: number;
}

/**
 * "Fund your card" for a Wirex cardholder.
 *
 * The same three steps as the Rain flow — pick a stablecoin, pick the chain it
 * is sent from, then deposit to the address shown — but every deposit lands in
 * this cardholder's Safe, where the card spends from:
 *
 * - On Fuse, the card deposit address (`CARD_FUND_DESTINATION_TYPE`, the card
 *   address for either issuer), which the backend delivers to the Safe on Fuse.
 * - USDC anywhere else: rhino.fi's wallet route, paying the Safe on Base (see
 *   `getCardFundRhinoDestination`), or a "More networks" chain's.
 * - USDT anywhere else: the card deposit address again, which our pipeline
 *   delivers to the Safe on Base (rhino.fi cannot deliver USDT there yet).
 *
 * EURC is offered beside the dollar stablecoins, to Wirex cardholders only - a
 * Rain card cannot spend from the Safe. It goes through rhino.fi's wallet route
 * as EURC to the cardholder's Safe on Base, which is where the Base
 * spend-module instance sells it for euro purchases.
 *
 * The local-currency rows are offered too: TransFi has no USDC-on-Fuse entry, so
 * the backend delivers the bought USDC to the card deposit address and the
 * direct-deposit pipeline carries it to the Safe.
 *
 * Above everything, where the backend and the device allow it, Apple Pay or
 * Google Pay through Wirex: it pays USDC or EURC into the Safe on Base, and runs
 * the deposit modal's own top-up steps embedded here, as the buy-crypto ones are.
 *
 * What differs is only how much of the options screen is offered:
 * `WIREX_CARD_FUND_SECTIONS` leaves everything else off until the matching
 * backend leg exists. That is why this is a separate component rather than a
 * flag on `CardDirectDepositModal` — it needs none of that modal's other
 * machinery (thirdweb wallet connect, virtual accounts, the move-from-Solid
 * handoff), so one file serves web desktop, web mobile and native alike.
 */
export default function WirexCardFundModal({
  trigger = null,
  isOpen: isOpenProp,
  onOpenChange,
  suggestedAmountUsd,
}: WirexCardFundModalProps) {
  const { provider } = useCardProvider();
  const resetTransfi = useTransfiStore(state => state.reset);
  const setTransfiCurrency = useTransfiStore(state => state.setFiatCurrency);

  // Uncontrolled by default (trigger drives it); controlled when isOpen is passed,
  // e.g. by the home "Add Funds" pill, which has no trigger of its own.
  const isControlled = isOpenProp !== undefined;
  const [isOpenState, setIsOpenState] = useState(false);
  const isOpen = isControlled ? isOpenProp : isOpenState;
  const [stepState, setStepState] = useState<{ current: Step; previous: ModalState }>({
    current: 'options',
    previous: CLOSE_STATE,
  });
  const [buyCryptoModal, setBuyCryptoModal] = useState<DepositModal | null>(null);
  // The Apple Pay / Google Pay top-up steps, embedded like the buy-crypto ones.
  const [walletTopUpModal, setWalletTopUpModal] = useState<DepositModal | null>(null);
  const walletTopUpMethod = useWalletTopUpStore(state => state.method);
  const [selectedToken, setSelectedToken] = useState('USDC');
  const [selectedChainId, setSelectedChainId] = useState<number | undefined>(undefined);
  const [depositAddress, setDepositAddress] = useState<string | undefined>(undefined);
  // Set when a row rhino.fi serves was picked: the address step shows its address.
  const [rhinoSelection, setRhinoSelection] = useState<RhinoDepositSelection | undefined>(
    undefined,
  );
  const rhinoAssets = useOfferedRhinoDepositAssets();
  const [selectedHolding, setSelectedHolding] = useState<MovableHolding | undefined>(undefined);
  const {
    holdings,
    swappable,
    isLoading: areHoldingsLoading,
    isRhinoUnavailable,
    retryRhino,
  } = useMovableHoldings();

  const { mutate: prepareSession } = useMutation({
    mutationFn: ({ chainId, token }: { chainId: number; token: string }) =>
      withRefreshToken(() =>
        createDirectDepositSession(chainId, token, CARD_FUND_DESTINATION_TYPE),
      ),
    onSuccess: data => {
      if (data?.walletAddress) setDepositAddress(data.walletAddress);
    },
  });

  const baseModal = MODAL_STATES[stepState.current];
  const currentModal = buyCryptoModal ?? walletTopUpModal ?? baseModal;
  const currentModalRef = useRef<ModalState>(currentModal);
  currentModalRef.current = currentModal;

  const goToStep = useCallback((nextStep: Step) => {
    setBuyCryptoModal(null);
    setWalletTopUpModal(null);
    setStepState({ current: nextStep, previous: currentModalRef.current });
  }, []);

  // Back to the options, with nothing of the last visit kept. Idempotent: a close
  // through `handleOpenChange` runs it twice.
  const resetFlow = useCallback(() => {
    setStepState({ current: 'options', previous: CLOSE_STATE });
    setBuyCryptoModal(null);
    setWalletTopUpModal(null);
    // Drops a quote's checkout token along with everything else of the top-up.
    useWalletTopUpStore.getState().reset();
    setDepositAddress(undefined);
    setSelectedChainId(undefined);
    setRhinoSelection(undefined);
    setSelectedHolding(undefined);
  }, []);

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!isControlled) setIsOpenState(open);
      onOpenChange?.(open);
      if (!open) resetFlow();
    },
    [isControlled, onOpenChange, resetFlow],
  );

  // A parent that closes the controlled modal never calls `handleOpenChange`, so
  // reset on the way to closed too, whoever closed it. Only on that transition: a
  // closed instance mounting must not reset a top-up the deposit modal is running.
  const wasOpenRef = useRef(isOpen);
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) resetFlow();
    wasOpenRef.current = isOpen;
  }, [isOpen, resetFlow]);

  const navigateBuyCrypto = useCallback(
    (nextModal: DepositModal) => {
      const target = getEmbeddedBuyCryptoTarget(nextModal);
      if (target === 'close') {
        handleOpenChange(false);
        return;
      }
      if (target === 'entry') {
        goToStep('options');
        return;
      }
      setStepState(prev => ({ ...prev, previous: currentModalRef.current }));
      setBuyCryptoModal(target);
    },
    [goToStep, handleOpenChange],
  );
  const { handleBuyCryptoPress } = useBuyCryptoEntry(navigateBuyCrypto);

  // The top-up steps navigate with deposit-modal states: closing leaves this
  // modal, and the "Deposit with" chooser is these funding options.
  const navigateWalletTopUp = useCallback(
    (nextModal: DepositModal) => {
      const target = getEmbeddedWalletTopUpTarget(nextModal);
      if (target === 'close') {
        handleOpenChange(false);
        return;
      }
      if (target === 'entry') {
        goToStep('options');
        return;
      }
      setStepState(prev => ({ ...prev, previous: currentModalRef.current }));
      setWalletTopUpModal(target);
    },
    [goToStep, handleOpenChange],
  );
  const walletTopUp = useWalletTopUpEntry(
    'card_fund',
    navigateWalletTopUp,
    isOpen && stepState.current === 'options' && !buyCryptoModal && !walletTopUpModal,
  );
  // "Not in your region": a full-screen view with its own back button and headline.
  const isWalletTopUpRegion = isWalletTopUpRegionModal(walletTopUpModal);

  const handleTokenPress = useCallback(
    (symbol: string) => {
      setSelectedToken(symbol);
      setSelectedChainId(undefined);
      setDepositAddress(undefined);
      setRhinoSelection(undefined);
      goToStep('networks');
    },
    [goToStep],
  );

  // rhino.fi on every row but Base's and Fuse's: a row it has a wallet route
  // from (see `getCardFundRhinoDestination`) shows the rhino.fi address, and
  // only an own row (Base, where rhino.fi pays out, and Fuse) mints the card's
  // direct-deposit session. The list offers nothing else, and nothing else is
  // acted on here either.
  const handleNetworkSelect = useCallback(
    (chainId: number) => {
      const row = resolveRhinoRow(rhinoAssets, {
        chainId,
        destinationType: getCardFundRhinoDestination(selectedToken, CardProvider.WIREX),
        symbol: selectedToken,
      });
      if (!isOfferedRhinoRow(row)) return;

      track(TRACKING_EVENTS.NETWORK_SELECTED, {
        chain_id: chainId,
        token_symbol: selectedToken,
        deposit_type: 'wirex_card_direct_deposit',
        via_rhino: row.kind === 'rhino',
      });

      setRhinoSelection(row.kind === 'rhino' ? row.selection : undefined);
      setSelectedChainId(chainId);
      setDepositAddress(undefined);
      if (row.kind === 'own') prepareSession({ chainId, token: selectedToken });
      goToStep('address');
    },
    [goToStep, prepareSession, rhinoAssets, selectedToken],
  );

  // A "More networks" chain from under the list. Its address step fetches the
  // user's rhino.fi address itself, so no direct-deposit session is minted.
  const handleRhinoNetworkSelect = useCallback(
    (selection: RhinoDepositSelection) => {
      setSelectedChainId(undefined);
      setDepositAddress(undefined);
      setRhinoSelection(selection);
      goToStep('address');
    },
    [goToStep],
  );

  // A local currency (BRL, BDT…) starts a fresh onramp preseeded with it. The
  // buy-crypto steps now replace this modal's content without closing its shell.
  // The bought USDC is delivered to this cardholder's card deposit
  // address, so it ends up spendable in their Safe — which is why the row belongs
  // in the card funding flow at all.
  const handleLocalCurrencyPress = useCallback(
    (code: string) => {
      track(TRACKING_EVENTS.DEPOSIT_METHOD_SELECTED, {
        deposit_method: 'buy_crypto',
        currency: code,
      });
      resetTransfi();
      setTransfiCurrency(code);

      void handleBuyCryptoPress();
    },
    [handleBuyCryptoPress, resetTransfi, setTransfiCurrency],
  );

  // Onramper's hosted widget, rendered inside this modal by the same embedded
  // navigator the TransFi screens use — so back and the title come from
  // lib/buyCryptoFlow, not from a step of our own.
  const handleMoveFromWalletPress = useCallback(() => {
    track(TRACKING_EVENTS.DEPOSIT_METHOD_SELECTED, {
      deposit_method: 'wirex_move_from_wallet',
    });
    setSelectedHolding(undefined);
    goToStep('moveHoldings');
  }, [goToStep]);

  const handleHoldingSelect = useCallback(
    (holding: MovableHolding) => {
      setSelectedHolding(holding);
      goToStep('moveAmount');
    },
    [goToStep],
  );

  // A holding the card cannot take as is (ETH on Ethereum, say): hand it to the
  // swap form, preset to USDC on Fuse — the USDC the card spends, so the swap's
  // output is spendable as it lands, with no move after it. The fund sheet closes
  // first and the swap dialog opens once it has gone, as DepositTypeSelection
  // does for Buy FUSE: two sheets mounting at once is what that delay avoids.
  const handleSwapPress = useCallback(
    (holding: SwappableHolding) => {
      track(TRACKING_EVENTS.DEPOSIT_METHOD_SELECTED, {
        deposit_method: 'wirex_swap_to_card',
        chain_id: holding.chainId,
        selected_token: holding.symbol,
      });
      handleOpenChange(false);
      setTimeout(() => {
        const { selectCurrency, resetForm, setModal } = useSwapState.getState().actions;
        selectCurrency(SwapField.INPUT, holding.tokenAddress as Address, holding.chainId);
        selectCurrency(SwapField.OUTPUT, USDC_STARGATE, fuse.id);
        resetForm();
        setModal(SWAP_MODAL.OPEN_FORM);
      }, 200);
    },
    [handleOpenChange],
  );

  // The transfer is out; the pipeline's own "Card deposit" activity takes over
  // from here, so there is nothing left for this modal to show.
  const handleMoveSubmitted = useCallback(() => {
    handleOpenChange(false);
  }, [handleOpenChange]);

  // The webhook has seen the transfer — hand the user straight to its progress screen.
  const handleDepositDetected = useCallback(
    (clientTxId: string) => {
      handleOpenChange(false);
      router.push(`/activity/${clientTxId}`);
    },
    [handleOpenChange],
  );

  const handleBack = useCallback(() => {
    if (buyCryptoModal) {
      const target = getBuyCryptoBackTarget(buyCryptoModal);
      if (target === 'entry') {
        goToStep('options');
      } else if (target) {
        navigateBuyCrypto(target);
      }
      return;
    }
    if (walletTopUpModal) {
      const target = getWalletTopUpBackTarget(walletTopUpModal);
      if (target === 'entry') {
        goToStep('options');
      } else if (target === 'close') {
        handleOpenChange(false);
      } else {
        // Back to the amount: this quote and its checkout token are done with.
        useWalletTopUpStore.getState().clearQuote();
        navigateWalletTopUp(target);
      }
      return;
    }
    setStepState(prev => ({
      current: BACK_STEP[prev.current] ?? 'options',
      previous: MODAL_STATES[prev.current],
    }));
  }, [
    buyCryptoModal,
    goToStep,
    handleOpenChange,
    navigateBuyCrypto,
    navigateWalletTopUp,
    walletTopUpModal,
  ]);

  // The only entry point is already Wirex-only, but this is the chokepoint they
  // all pass through: a Rain cardholder must never be sent down this flow, whose
  // funds land in their Safe rather than on their card.
  if (provider !== CardProvider.WIREX) return null;

  const { current: step, previous: previousModal } = stepState;
  const canGoBack = buyCryptoModal
    ? getBuyCryptoBackTarget(buyCryptoModal) !== null
    : walletTopUpModal
      ? canGoBackFromWalletTopUp(walletTopUpModal)
      : step !== 'options';

  const title = (() => {
    if (buyCryptoModal) return getBuyCryptoTitle(buyCryptoModal);
    if (walletTopUpModal) return getWalletTopUpTitle(walletTopUpModal, walletTopUpMethod);
    if (step === 'networks') return selectedToken;
    if (step === 'address') return `Deposit ${selectedToken}`;
    if (step === 'moveHoldings') return CARD_FUND_MOVE_COPY.wirex.title;
    if (step === 'moveAmount') return `Move ${selectedHolding?.symbol ?? ''}`.trim();
    return 'Fund your card';
  })();

  const titleIcon =
    !buyCryptoModal && !walletTopUpModal && (step === 'networks' || step === 'address') ? (
      <Image
        source={getCardFundTokenIcon(selectedToken)}
        style={TITLE_ICON_STYLE}
        contentFit="cover"
      />
    ) : undefined;

  const content = (() => {
    if (buyCryptoModal) {
      return <BuyCryptoFlowContent modal={buyCryptoModal} navigate={navigateBuyCrypto} />;
    }
    if (walletTopUpModal) {
      return (
        <WalletTopUpFlowContent
          modal={walletTopUpModal}
          navigate={navigateWalletTopUp}
          onBack={handleBack}
        />
      );
    }
    if (step === 'options') {
      return (
        <>
          {/* Renders nothing; on native it is what tells the row whether this phone can pay. */}
          <WalletTopUpProbe />
          <CardFundOptions
            onTokenPress={handleTokenPress}
            tokens={WIREX_CARD_FUND_TOKENS}
            onLocalCurrencyPress={handleLocalCurrencyPress}
            onMoveFromSavingsPress={handleMoveFromWalletPress}
            walletTopUp={walletTopUp.visible ? walletTopUp : undefined}
            sections={WIREX_CARD_FUND_SECTIONS}
            moveFromSolidCopy={CARD_FUND_MOVE_COPY.wirex}
          />
        </>
      );
    }

    if (step === 'networks') {
      return (
        <CardFundNetworks
          symbol={selectedToken}
          cardProvider={CardProvider.WIREX}
          onSelect={handleNetworkSelect}
          onSelectRhino={handleRhinoNetworkSelect}
        />
      );
    }

    if (step === 'moveHoldings') {
      return (
        <WirexMoveHoldings
          holdings={holdings}
          swappable={swappable}
          isLoading={areHoldingsLoading}
          onSelect={handleHoldingSelect}
          onSwap={handleSwapPress}
          onRetryUnavailable={isRhinoUnavailable ? retryRhino : undefined}
        />
      );
    }

    if (step === 'moveAmount') {
      // Balances poll under the sheet, so the form is fed the freshest reading of
      // the holding it was opened on — but it falls back to that opening reading
      // rather than unmounting when the row goes away. A transfer is in flight
      // for most of the time this screen is up, and dropping the component that
      // owns it mid-send loses the confirmation for a transaction that still
      // happens. A balance that has genuinely moved on fails at the chain
      // instead, with an error the user can read.
      const holding =
        (selectedHolding &&
          holdings.find(
            candidate =>
              candidate.chainId === selectedHolding.chainId &&
              candidate.tokenAddress === selectedHolding.tokenAddress,
          )) ||
        selectedHolding;

      if (!holding) {
        return (
          <WirexMoveHoldings
            holdings={holdings}
            swappable={swappable}
            isLoading={areHoldingsLoading}
            onSelect={handleHoldingSelect}
            onSwap={handleSwapPress}
            onRetryUnavailable={isRhinoUnavailable ? retryRhino : undefined}
          />
        );
      }

      return (
        // Keyed so picking a different holding starts with an empty amount rather
        // than one validated against the previous token's balance.
        <WirexMoveAmount
          key={`${holding.chainId}:${holding.tokenAddress}`}
          holding={holding}
          suggestedAmount={suggestedAmountUsd}
          onDone={handleMoveSubmitted}
        />
      );
    }

    if (step === 'address' && rhinoSelection) {
      return (
        <RhinoDepositAddress
          selection={rhinoSelection}
          onChangeNetwork={handleBack}
          onDepositDetected={handleDepositDetected}
        />
      );
    }

    return (
      <CardFundDepositAddress
        address={depositAddress}
        symbol={selectedToken}
        chainId={selectedChainId ?? 0}
        cardProvider={CardProvider.WIREX}
        onChangeNetwork={handleBack}
        onDepositDetected={handleDepositDetected}
      />
    );
  })();

  return (
    <ResponsiveModal
      currentModal={currentModal}
      previousModal={previousModal}
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      trigger={trigger}
      title={title}
      titleIcon={titleIcon}
      // The funding flow is designed at phone width; 450px keeps the desktop
      // card at the same proportions instead of stretching to max-w-lg. The
      // region screen is full-bleed, as the deposit dialog shows it.
      contentClassName={
        isWalletTopUpRegion
          ? 'mt-0 overflow-hidden bg-[#111] px-0 pb-0 pt-0 md:h-[90vh] md:w-screen md:max-w-[450px] md:!px-0 md:!pt-0'
          : 'md:max-w-[450px]'
      }
      containerClassName={isWalletTopUpRegion ? 'gap-0' : undefined}
      hideHeader={isWalletTopUpRegion}
      disableScroll={isWalletTopUpRegion}
      fillViewportHeight={isWalletTopUpRegion}
      showBackButton={canGoBack}
      onBackPress={handleBack}
      shouldAnimate={previousModal.name !== 'close'}
      isForward={currentModal.number > previousModal.number}
      contentKey={buyCryptoModal?.name ?? walletTopUpModal?.name ?? step}
    >
      {content}
    </ResponsiveModal>
  );
}
