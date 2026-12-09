import { create } from 'zustand';

import { SEND_MODAL } from '@/constants/modals';
import { SendModal, TokenBalance, TransactionStatusModal } from '@/lib/types';
import { CrossChainSendQuote, CrossChainSendRecord } from '@/lib/types/cross-chain-send';

/**
 * How the recipient was picked, for analytics on the send events: a Recent
 * row, a saved contact, an address typed or pasted, or a new address offered
 * from the search. Tells whether people copy addresses out of their history.
 */
export type RecipientSource = 'recent' | 'contact' | 'typed' | 'new_address' | 'unknown';

interface SendState {
  currentModal: SendModal;
  previousModal: SendModal;
  /** Recipient screen to return to from the form, contact editor or scanner. */
  recipientModal: SendModal;
  /** Token-specific triggers skip the general send-method chooser. */
  entryModal: SendModal;
  transaction: TransactionStatusModal;
  currentTokenAddress: string | null;
  selectedToken: TokenBalance | null;
  amount: string;
  address: string;
  name: string;
  searchQuery: string;
  recipientSource: RecipientSource;
  /**
   * Cross-chain send: the flow was opened on a bridgeable Fuse token, so a
   * picked recipient goes to the network step instead of the regular form.
   */
  isCrossChain: boolean;
  /**
   * How the bridge flow was entered: a coin page's Send (`recipient`, the
   * network step follows the recipient) or picking a bridgeable token on the
   * regular send form (`token`). Decides where Back goes from the network step.
   */
  crossChainEntry: 'recipient' | 'token';
  /** Cross-chain send: the network the recipient receives on. */
  destinationChainId: number | null;
  /** Cross-chain send: the quote the Review step shows and the voucher is priced against. */
  crossChainQuote: CrossChainSendQuote | null;
  /** Cross-chain send: the authorised send, tracked on the "On its way" screen. */
  crossChainSend: CrossChainSendRecord | null;
  setModal: (modal: SendModal) => void;
  setEntryModal: (modal: SendModal) => void;
  setTransaction: (transaction: TransactionStatusModal) => void;
  setCurrentTokenAddress: (address: string) => void;
  setSelectedToken: (token: TokenBalance | null) => void;
  setAmount: (amount: string) => void;
  setAddress: (address: string) => void;
  setName: (name: string) => void;
  setSearchQuery: (query: string) => void;
  setRecipientSource: (source: RecipientSource) => void;
  setIsCrossChain: (isCrossChain: boolean) => void;
  setCrossChainEntry: (entry: 'recipient' | 'token') => void;
  setDestinationChainId: (chainId: number | null) => void;
  setCrossChainQuote: (quote: CrossChainSendQuote | null) => void;
  setCrossChainSend: (send: CrossChainSendRecord | null) => void;
  clearForm: () => void;
  resetAll: () => void;
}

const EMPTY_FORM = {
  entryModal: SEND_MODAL.OPEN_SEND_OPTIONS,
  recipientModal: SEND_MODAL.OPEN_SEND_OPTIONS,
  transaction: {},
  currentTokenAddress: null,
  selectedToken: null,
  amount: '',
  address: '',
  name: '',
  searchQuery: '',
  recipientSource: 'unknown' as RecipientSource,
  isCrossChain: false,
  crossChainEntry: 'recipient' as 'recipient' | 'token',
  destinationChainId: null,
  crossChainQuote: null,
  crossChainSend: null,
};

export const useSendStore = create<SendState>()((set, get) => ({
  currentModal: SEND_MODAL.CLOSE,
  previousModal: SEND_MODAL.CLOSE,
  ...EMPTY_FORM,

  setModal: modal =>
    set({
      previousModal: get().currentModal,
      currentModal: modal,
      ...([SEND_MODAL.OPEN_SEND_OPTIONS.name, SEND_MODAL.OPEN_SEND_SEARCH.name].includes(modal.name)
        ? { recipientModal: modal }
        : {}),
    }),
  setEntryModal: entryModal => set({ entryModal }),
  setTransaction: transaction => set({ transaction }),
  setCurrentTokenAddress: address => set({ currentTokenAddress: address }),
  setSelectedToken: token => set({ selectedToken: token }),
  setAmount: amount => set({ amount }),
  setAddress: address => set({ address }),
  setName: name => set({ name }),
  setSearchQuery: query => set({ searchQuery: query }),
  setRecipientSource: recipientSource => set({ recipientSource }),
  setIsCrossChain: isCrossChain => set({ isCrossChain }),
  setCrossChainEntry: crossChainEntry => set({ crossChainEntry }),
  setDestinationChainId: chainId => set({ destinationChainId: chainId }),
  setCrossChainQuote: quote => set({ crossChainQuote: quote }),
  setCrossChainSend: send => set({ crossChainSend: send }),
  clearForm: () => set({ ...EMPTY_FORM }),
  resetAll: () =>
    set({
      currentModal: SEND_MODAL.CLOSE,
      previousModal: SEND_MODAL.CLOSE,
      ...EMPTY_FORM,
    }),
}));

/**
 * Check if there is unsaved data in the send form.
 * Used to determine if a discard confirmation dialog should be shown.
 */
export const hasUnsavedSendData = (): boolean => {
  const state = useSendStore.getState();
  return !!(
    state.amount ||
    state.address ||
    state.selectedToken ||
    state.name ||
    state.destinationChainId
  );
};

/**
 * Where the Send modal goes once a recipient is picked (search row, typed
 * address, new contact, QR): the network step in the cross-chain flow, the
 * regular send form otherwise.
 */
export const recipientNextModal = () =>
  useSendStore.getState().isCrossChain ? SEND_MODAL.OPEN_CROSS_CHAIN_NETWORK : SEND_MODAL.OPEN_FORM;
