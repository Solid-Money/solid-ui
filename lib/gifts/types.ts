import type { Address } from 'viem';

/** Mirrors the backend's gift-packets DTOs (accounts service). */
export type GiftSymbol = 'USDC' | 'soUSD';

export type GiftToken = {
  symbol: GiftSymbol;
  address: Address;
  decimals: number;
  /** What one token is worth, to size a gift typed in dollars. */
  usdPrice: number;
};

export type GiftConfig = {
  enabled: boolean;
  chainId: number;
  contract: Address;
  tokens: GiftToken[];
  minPacketUsd: number;
  maxPacketUsd: number;
  maxDailySendUsd: number;
  remainingTodayUsd: number;
  bonus: {
    enabled: boolean;
    paidTo: 'recipient' | 'both';
    bonusUsd: number;
    senderBonusUsd: number;
    minPacketUsd: number;
    purchaseWindowDays: number;
  };
};

export type GiftBonusStatus =
  | 'credited'
  | 'qualified'
  | 'paying'
  | 'submitted'
  | 'paid'
  | 'expired'
  | 'failed';

export type SentGift = {
  id: string;
  depositIndex: number;
  symbol: string;
  amountUsd: number;
  theme: string;
  message?: string;
  /** `opened`: collected, by someone who isn't on Solid or whose app never said. */
  status: 'active' | 'claimed' | 'reclaimed' | 'opened';
  createdAt: string;
  claimedAt?: string;
  reclaimedAt?: string;
  bonusRefusal?: string;
  senderBonus?: { status: GiftBonusStatus; bonusUsd: number; expiresAt: string; paidAt?: string };
};

export type SentGifts = {
  gifts: SentGift[];
  summary: { earnedUsd: number; pendingUsd: number; friendsCounted: number; friendsMax: number };
};

export type PublicGift = {
  depositIndex: number;
  symbol: string;
  amountUsd: number;
  state: 'waiting' | 'opened' | 'taken_back';
  theme: string;
  message?: string;
  /** What a new user earns by opening it; 0 when this gift earns none. */
  bonusUsd: number;
  bonusWindowDays: number;
};

export type GiftClaimResult = {
  packet: SentGift | null;
  bonus: { status: GiftBonusStatus; bonusUsd: number; expiresAt: string } | null;
  bonusRefusal?: string;
};
