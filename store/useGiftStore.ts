import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import mmkvStorage from '@/lib/mmvkStorage';

const STORAGE_KEY = 'solid-gifts';

/** A gift on its way from this device, until the backend has it on record. */
export type OutgoingGift = {
  /** The public half of its link; the secret is in secure storage under it. */
  key: string;
  userId: string;
  theme: string;
  message?: string;
  createdAt: number;
  /** Base's latest block when it was sent: where a lost one is looked for. */
  fromBlock: string;
  userOpHash?: `0x${string}`;
  txHash?: `0x${string}`;
  depositIndex?: number;
};

/** A gift opened on this device and not collected yet. */
export type WaitingGift = {
  index: number;
  key: string;
  /** Set once collecting it was sent, so a closed app can pick it up. */
  claimUserOpHash?: `0x${string}`;
  claimUserId?: string;
  claimSentAt?: number;
};

/** How long we keep asking what became of a claim before believing it never happened. */
const CLAIM_LOOKUP_MS = 24 * 60 * 60 * 1000;

/**
 * Collecting it was sent from here and we haven't heard the outcome. The gift
 * then reads as opened because we opened it, so it mustn't be forgotten yet.
 */
export const isClaimUnresolved = (gift: WaitingGift | null, now = Date.now()): boolean =>
  !!gift?.claimUserOpHash && now - (gift.claimSentAt ?? 0) < CLAIM_LOOKUP_MS;

/** A gift collected or taken back on chain, until the backend has been told. */
export type GiftReport = {
  kind: 'claim' | 'take_back';
  index: number;
  txHash: `0x${string}`;
  userId: string;
};

interface GiftState {
  outgoing: OutgoingGift[];
  /** Links made here that can be shared again: gift number → its key. */
  sentKeys: Record<string, string>;
  waiting: WaitingGift | null;
  reports: GiftReport[];

  putOutgoing: (gift: OutgoingGift) => void;
  patchOutgoing: (key: string, patch: Partial<OutgoingGift>) => void;
  dropOutgoing: (key: string) => void;
  rememberSentKey: (index: number, key: string) => void;
  forgetSentKey: (index: number) => void;
  setWaiting: (gift: WaitingGift) => void;
  patchWaiting: (index: number, patch: Partial<WaitingGift>) => void;
  /** Collected, taken back or opened by someone else. */
  clearWaiting: (index: number) => void;
  addReport: (report: GiftReport) => void;
  dropReport: (index: number) => void;
}

/**
 * What this device knows about gifts that the backend doesn't, or not yet. No
 * secrets here: those are in `lib/gifts/secretStorage`.
 */
export const useGiftStore = create<GiftState>()(
  persist(
    set => ({
      outgoing: [],
      sentKeys: {},
      waiting: null,
      reports: [],

      putOutgoing: gift =>
        set(state => ({ outgoing: [...state.outgoing.filter(g => g.key !== gift.key), gift] })),
      patchOutgoing: (key, patch) =>
        set(state => ({
          outgoing: state.outgoing.map(g => (g.key === key ? { ...g, ...patch } : g)),
        })),
      dropOutgoing: key => set(state => ({ outgoing: state.outgoing.filter(g => g.key !== key) })),
      rememberSentKey: (index, key) =>
        set(state => ({ sentKeys: { ...state.sentKeys, [index]: key } })),
      forgetSentKey: index =>
        set(state => {
          const { [index]: _gone, ...sentKeys } = state.sentKeys;
          return { sentKeys };
        }),
      setWaiting: waiting => set({ waiting }),
      patchWaiting: (index, patch) =>
        set(state =>
          state.waiting?.index === index ? { waiting: { ...state.waiting, ...patch } } : state,
        ),
      clearWaiting: index =>
        set(state => (state.waiting?.index === index ? { waiting: null } : state)),
      addReport: report =>
        set(state => ({
          reports: [...state.reports.filter(r => r.index !== report.index), report],
        })),
      dropReport: index =>
        set(state => ({ reports: state.reports.filter(r => r.index !== index) })),
    }),
    { name: STORAGE_KEY, storage: createJSONStorage(() => mmkvStorage(STORAGE_KEY)) },
  ),
);
