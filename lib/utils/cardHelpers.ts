import { parseUnits } from 'viem';

import { CARD_FROZEN_BY_SOLID_CODE } from '@/constants/errors';
import {
  CardCollateralTokenBalanceDto,
  CardFeeCategory,
  CardFeeInfo,
  CardFeeStatus,
  CardFeeWaiveReason,
  CardProvider,
  CardRefundDetails,
  CardResponse,
  CardSpendDetails,
  CardStatus,
  CardTransaction,
  CardTransactionCategory,
  CardTransactionFee,
  Cashback,
  CashbackCurrency,
  CashbackInfo,
  CashbackStatus,
  CashbackType,
  CryptoTransactionDetails,
  FreezeInitiator,
  KycStatus,
} from '@/lib/types';

import type { VirtualAccountProvider } from '@/hooks/useVirtualAccountProvider';

/** The freeze fields every card surface reads, so callers can pass a partial. */
type FreezeState = Pick<CardResponse, 'status' | 'freezes'> | undefined | null;

/**
 * Whether the cardholder may lift the freeze that's currently on their card.
 *
 * `freezes` is the only signal for this, and it doesn't mean the same thing on
 * every issuer: Bridge returns the provider's own records, while Rain and Wirex
 * return none and the backend synthesises an entry from our card row. Both
 * converge on one rule — a frozen card carries an entry naming who froze it, and
 * only the customer's own freeze may be lifted from the app. A provider freeze
 * (compliance, suspected fraud) has to go through support.
 *
 * An empty list on a frozen card is not permission: it means nothing is on file,
 * so treat it as somebody else's freeze.
 */
const canCustomerUnfreezeCard = (cardDetails: FreezeState): boolean => {
  if (cardDetails?.status !== CardStatus.FROZEN) return false;
  return !!cardDetails.freezes?.some(freeze => freeze.initiator === FreezeInitiator.CUSTOMER);
};

/**
 * Whether to offer the freeze toggle at all. Freezing is always available on a
 * live card; unfreezing only when the customer's own freeze is what's in place.
 *
 * Shared by the card pane and the desktop header — when the two derived it
 * separately, a fix to one silently left the other showing a different set of
 * actions for the same card.
 */
export const canToggleCardFreeze = (cardDetails: FreezeState): boolean =>
  cardDetails?.status !== CardStatus.FROZEN || canCustomerUnfreezeCard(cardDetails);

/**
 * KYC states where we move no money for the customer in either direction.
 *
 * Paused and offboarded are holds on the person rather than on the card, so they
 * are the one thing that stops a withdrawal too — a card-level problem doesn't.
 * Anything else, an unresolved status included, leaves both actions offered.
 *
 * Takes a bare string because that is what `/bridge-customer` is typed as: the
 * endpoint passes Bridge's status through unmodelled, and only the two values
 * named here are acted on, so an unrecognised one restricts nothing.
 */
export const isCustomerFundsRestricted = (status: string | undefined | null): boolean =>
  status === KycStatus.PAUSED || status === KycStatus.OFFBOARDED;

/** What the card action row needs to know before offering to move money. */
export interface CardFundsAccess {
  /** The card is frozen — by the cardholder or by the provider. */
  isCardFrozen: boolean;
  /** KYC is paused or the customer is offboarded — see `isCustomerFundsRestricted`. */
  isCustomerRestricted: boolean;
  /**
   * Which issuer the card is on. `null`/`undefined` while it is still
   * resolving — treated as Rain, so a slow query never hides an action a Rain
   * cardholder has.
   */
  provider?: CardProvider | null;
}

/**
 * Whether to offer Add funds.
 *
 * A frozen card cannot spend, so a deposit onto one only moves the user's
 * balance somewhere it does less for them. The action waits for the unfreeze.
 */
export const canAddFundsToCard = ({
  isCardFrozen,
  isCustomerRestricted,
}: CardFundsAccess): boolean => !isCardFrozen && !isCustomerRestricted;

/**
 * Whether to offer Withdraw. Deliberately does **not** read `isCardFrozen`.
 *
 * Withdrawing used to be gated with Add funds on one `canMoveCardFunds` flag,
 * which read as symmetric and isn't. A freeze stops the card spending; it does
 * not touch the collateral, and a Rain withdrawal doesn't go through the card at
 * all — it moves tokens out of the collateral proxy, which Rain signs for a
 * frozen card exactly as it does for a live one. Our own withdraw endpoints
 * carry no card-status check either. So hiding the button withheld an action
 * that was available the whole time, from the users most likely to want it: a
 * card frozen for suspected fraud, or one the cardholder froze precisely because
 * they were done with it and wanted their money back.
 *
 * A provider freeze is treated the same as the customer's own here. Unlike
 * unfreezing — which would undo a compliance hold and so has to go through
 * support — taking collateral out is not a way around the freeze, and the API
 * permits it either way; hiding the button would only hide it from the app.
 *
 * It does read the issuer, for the same reason {@link canDepositToCard} does.
 * A Wirex card holds no balance of its own, so there is no collateral proxy to
 * withdraw from and no backend endpoint that would serve one — the withdraw
 * screen's Rain-only collateral query never even runs, leaving the cardholder
 * on "$0" with Max greyed out while their card reports a balance. Their money
 * is in savings and comes out through the savings withdrawal, so offering this
 * action was offering a dead end.
 */
export const canWithdrawFromCard = ({ isCustomerRestricted, provider }: CardFundsAccess): boolean =>
  !isCustomerRestricted && cardHoldsBalance(provider);

/**
 * Whether this card can be funded by depositing onto it.
 *
 * Rain cards are prefunded — the user moves soUSD onto the card and spends the
 * balance sitting there. Wirex cards under External Authorization have no balance
 * of their own: Wirex pays the merchant from its own Master Account and our backend
 * debits the user's Safe on settlement. So a deposit to a Wirex card has no
 * destination, and every "Add funds" entry point (the card action row, the wallet's
 * balance breakdown, the wallet action bar) has to agree about that.
 *
 * A Wirex cardholder registers their Safe with `SolidCashModule` instead — see
 * `useCardSpendRegistration`. Their savings balance IS their card balance.
 *
 * `null`/`undefined` means the issuer is not resolved yet; deposits are offered by
 * default so a Rain cardholder never loses the action to a slow query.
 */
export const canDepositToCard = (provider: CardProvider | null | undefined): boolean =>
  provider !== CardProvider.WIREX;

/**
 * Whether the wallet's USD bank rail (Wire transfer / ACH) is offered.
 *
 * Keyed on which provider issues the user's VIRTUAL ACCOUNT, not on who issues
 * their card. The exclusion only ever had one reason — a Wirex virtual account
 * is a EUR IBAN, with no wire or ACH — and that is a fact about the account,
 * not the card. Its euros are offered as the Cash list's EUR row instead.
 *
 * Reading it off the card would hide the rail from a Wirex cardholder who
 * opened a Rain account before Wirex launched its own; that account does
 * support wire and ACH and does settle into the Safe.
 *
 * `loading` counts as having the rail, so the row does not pop in for everyone
 * while the lookup settles; the entry point re-reads the provider when pressed.
 *
 * This is the WALLET deposit flow only. "Fund your card" still leaves the rail
 * off for a Wirex cardholder (`WIREX_CARD_FUND_SECTIONS.cashDeposit`), and that
 * is still right: a Rain account funds the Safe, which is not where a Wirex
 * card spends from.
 */
export const canFundByUsdBankTransfer = (
  virtualAccountProvider: VirtualAccountProvider | null | undefined,
): boolean => virtualAccountProvider !== 'wirex';

/**
 * Whether the savings Deposit button opens the direct-deposit flow — currency,
 * then chain, then an address to send to — rather than the amount form that
 * moves a balance already held in Solid.
 *
 * Everyone but Wirex. The two are not one screen in two styles: one brings new
 * money in from outside, the other moves money that is already here, so this
 * decides what the button can do and not only how it looks.
 *
 * A Wirex cardholder funds savings by funding their wallet — settlement draws on
 * the Safe, so the wallet deposit flow already covers them — which leaves the
 * savings button for the one thing that flow does not do: moving an existing
 * balance across. A Rain cardholder's wallet and card are separate pots, and
 * neither is savings, so their savings button is the only way new money reaches
 * the vault directly.
 *
 * `null`/`undefined` means the issuer has not resolved yet, and reads as not
 * Wirex — the same default {@link canDepositToCard} takes, and the same one a
 * user with no card falls under.
 */
export const usesDirectSavingsDeposit = (provider: CardProvider | null | undefined): boolean =>
  provider !== CardProvider.WIREX;

/**
 * Whether the card carries a balance of its own, i.e. one that belongs in a total
 * of what the user holds.
 *
 * Delegates to {@link canDepositToCard} rather than repeating the rule, because it
 * is the same rule: a card you can deposit into is a prefunded card, and a
 * prefunded card is the only kind with money of its own. It gets its own name
 * because the callers ask different questions — one whether to offer a deposit,
 * this one whether the figure is a separate pot or a view onto savings.
 *
 * That distinction is what keeps the home total honest. A Wirex card's reported
 * "balance" is spendable soUSD, which is savings seen from the card's side, so
 * adding it to savings counts the same money twice.
 */
export const cardHoldsBalance = (provider: CardProvider | null | undefined): boolean =>
  canDepositToCard(provider);

/**
 * Whether the cardholder may be shown their card number, expiry and security code.
 *
 * Only ever false on a Wirex card, and for one reason: those cards hold no balance.
 * Wirex pays the merchant and our backend debits the user's Safe afterwards through
 * `SolidCashModule`, so with the module disabled — or the Safe never registered — there
 * is nothing to debit and every payment on those numbers is declined. Handing them over
 * is handing over a card that looks like it works, which is the same mistake as flipping
 * the card onto placeholder digits after a failed reveal.
 *
 * So the reveal is a spending decision, and `canCardSpend` is the module's own answer
 * (`isRegistered` on `useCardSpendRegistration` — module enabled *and* Safe registered,
 * both halves). Anything short of a positive reading blocks: a chain read still in
 * flight or one that failed is not permission, it is not knowing.
 *
 * A Rain card is unaffected. It is prefunded and has no module to enable, so there is no
 * such thing as a Rain card whose details are worth less than the card itself. An
 * unresolved issuer is treated as Rain here, matching {@link canDepositToCard} — a card
 * with no `SolidCashModule` behind it cannot be blocked on one.
 *
 * Note this is not about a card that merely *cannot spend right now*: a freeze, or a
 * guardian pause, is temporary and outside the cardholder's hands, and the numbers are
 * still theirs to read. This is about the permission the app asked them for and has not
 * got.
 */
export const canRevealCardDetails = ({
  provider,
  canCardSpend,
}: {
  provider: CardProvider | null | undefined;
  /** The module's live verdict: enabled on the Safe and the Safe registered. */
  canCardSpend: boolean;
}): boolean => provider !== CardProvider.WIREX || canCardSpend;

/**
 * Get initials from merchant/person name for avatar display
 */
export const getInitials = (name: string): string => {
  if (!name) return '?';
  const words = name.split(' ');
  if (words.length === 1) return name.substring(0, 2).toUpperCase();
  return (words[0][0] + (words[1]?.[0] || '')).toUpperCase();
};

/**
 * Get a consistent avatar color based on name hash
 */
export const getAvatarColor = (name: string): string => {
  const colors = [
    'bg-[#5B7C8D]', // teal/blue
    'bg-[#8B5A5A]', // red/brown
    'bg-[#6B5B8B]', // purple
    'bg-[#8B7A5A]', // brown/tan
    'bg-[#5A8B6B]', // green
  ];
  const hash = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  return colors[hash % colors.length];
};

/**
 * Get a consistent color palette for transaction merchant icons
 * Returns background and text colors based on merchant name hash
 */
export const getColorForTransaction = (merchantName: string): { bg: string; text: string } => {
  const colors = [
    { bg: 'rgba(127,230,242,0.25)', text: '#7fe6f2' }, // cyan
    { bg: 'rgba(242,127,129,0.25)', text: '#f27f81' }, // red
    { bg: 'rgba(165,127,242,0.25)', text: '#a57ff2' }, // purple
    { bg: 'rgba(242,194,127,0.25)', text: '#f2c27f' }, // orange
    { bg: 'rgba(127,242,158,0.25)', text: '#7ff29e' }, // green
    { bg: 'rgba(242,127,215,0.25)', text: '#f27fd7' }, // pink
  ];

  let hash = 0;
  for (let i = 0; i < merchantName.length; i++) {
    hash = merchantName.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

/**
 * What to call a card transaction in a list. The merchant is the name the user
 * recognises; the issuer's own description stands in for the rows that have no
 * merchant (funding, adjustments).
 */
export const getCardMerchantName = (
  transaction: Pick<CardTransaction, 'merchant_name' | 'description'>,
): string => transaction.merchant_name || transaction.description || 'Unknown';

/**
 * Where the card was used, as one line.
 *
 * City/country when the issuer breaks the address up (Rain), else the single
 * address line Wirex sends — without the fallback a Wirex row loses its location
 * entirely.
 */
export const getCardMerchantLocation = (
  transaction: Pick<CardTransaction, 'merchant_city' | 'merchant_country' | 'merchant_location'>,
): string | undefined =>
  [transaction.merchant_city, transaction.merchant_country].filter(Boolean).join(' ') ||
  transaction.merchant_location ||
  undefined;

/** Where a card was used, split into what the row shows and what a map needs. */
export interface CardMerchantPlace {
  /** "TEL AVIV, IL" — the city and country, and nothing else. */
  label: string;
  /** The fullest address on file, which is what the map is asked to find. */
  address: string;
}

/**
 * The Location row on a transaction's details: a short "TEL AVIV, IL" line that
 * opens the full address in a map.
 *
 * The two are separate because the issuers send different things. Rain breaks the
 * address into `merchant_city`/`merchant_country`; Wirex sends one address line
 * plus the country, and the backend splits its city out of that line. The row
 * shows city and country alone — a full street address wraps to three lines and
 * tells the user nothing they didn't already know about their own purchase — but
 * the street is exactly what makes the map land on the right place, so it is kept
 * for the tap.
 *
 * Falls back to the address line when there is no city, rather than showing
 * nothing: a row without a resolved city is still worth more than a blank.
 */
export const getCardMerchantPlace = (
  transaction: Pick<CardTransaction, 'merchant_city' | 'merchant_country' | 'merchant_location'>,
): CardMerchantPlace | undefined => {
  const address = transaction.merchant_location?.trim();
  const label =
    [transaction.merchant_city?.trim(), transaction.merchant_country?.trim()]
      .filter(Boolean)
      .join(', ') || address;

  if (!label) return undefined;

  return { label: label.toUpperCase(), address: address || label };
};

/**
 * A Google Maps search for where the card was used.
 *
 * The merchant's name leads the query. An address alone drops the user on a
 * street rather than on the business they are looking at, and for the city-only
 * addresses Rain sends it would drop them on the city centre — whereas
 * "mb burger, TEL AVIV, IL" finds the shop. Maps' universal cross-platform URL is
 * used so the same link opens the app on a phone and the site on the web.
 */
export const getCardMerchantMapsUrl = (place: CardMerchantPlace, merchantName?: string): string => {
  const query = [merchantName?.trim(), place.address].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
};

/**
 * Normalize amount for display.
 * Both Rain and Bridge amounts are returned as dollars from the backend.
 */
function normalizeCardAmount(amount: string, provider?: CardProvider | null): number {
  return parseFloat(amount);
}

/**
 * A balance turned into a plain numeric string an amount input can hold,
 * floored to the cent.
 *
 * `formatNumber` is for display only — it groups thousands ("1,234.56"), and
 * feeding that back into the field makes `Number()` NaN, so a "Max" press on a
 * balance over $1,000 failed validation. Flooring rather than rounding keeps
 * Max at or below the real balance: a maximum rounded a fraction of a cent
 * upwards is a withdrawal the provider rejects.
 */
export const toAmountInputValue = (amount: number): string => {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  return (Math.floor(amount * 100) / 100).toFixed(2);
};

/**
 * How a collateral asset is named in the UI: "USDC" when the chain answered
 * `symbol()`, else a short address.
 *
 * This lives here, platform-neutral, rather than beside the selector that first
 * needed it. It used to be exported from `ToDestinationSelector.web.tsx`, which
 * the native selector imported but never re-exported — so on iOS/Android
 * `import { assetLabel } from '.../ToDestinationSelector'` resolved to the
 * `.native` file and produced `undefined`. Calling it then threw "undefined is
 * not a function" from inside a render, taking the whole app to the error
 * boundary. A helper every platform shares has no business hanging off a
 * platform-specific module.
 */
export const assetLabel = (asset: CardCollateralTokenBalanceDto): string =>
  asset.symbol || `${asset.tokenAddress.slice(0, 6)}…${asset.tokenAddress.slice(-4)}`;

/**
 * The collateral assets the withdraw screen offers, richest first (the backend
 * already sorts them that way).
 *
 * Two things are dropped, for two different reasons:
 *
 *  - An asset whose balance could not be read. `availableUsd` is 0 for those and
 *    it does not mean "empty", so offering one can only quote a figure we do not
 *    have.
 *  - An asset that holds nothing. A withdrawal moves one named token, so picking
 *    an empty one has exactly one outcome: "No X is available to withdraw right
 *    now". The backend lists every token every Rain contract supports — one
 *    cardholder saw ten rows, eight of them $0 and two of them duplicate symbols
 *    of the funded pair — and burying the assets they could actually withdraw in
 *    that list is what made the screen look broken.
 *
 * The selected asset is always kept, even at $0: the list has to be able to show
 * what the trigger says is selected. And when nothing is funded at all, the whole
 * readable list comes back rather than an empty one — the user still needs to see
 * what the card holds, and an empty picker offers no way out of it.
 */
export const withdrawableAssetOptions = (
  assets: CardCollateralTokenBalanceDto[] | undefined,
  selectedTokenAddress?: string,
): CardCollateralTokenBalanceDto[] => {
  const readable = (assets ?? []).filter(asset => !asset.unavailableReason);
  const selected = selectedTokenAddress?.toLowerCase();
  const funded = readable.filter(
    asset => asset.balanceUsd > 0 || asset.tokenAddress.toLowerCase() === selected,
  );
  return funded.length ? funded : readable;
};

/**
 * Whether picking `asset` replaces the asset a withdrawal would currently draw
 * from — i.e. whether the amount already typed still belongs to the same cap.
 *
 * Re-picking the asset that is already selected is a no-op the user can perform
 * at any time (the row they tap is the one the trigger names), so treating every
 * pick as a change is how "$4.87, Max" became an empty amount field the moment
 * the picker closed.
 */
export const isDifferentCollateralAsset = (
  asset: CardCollateralTokenBalanceDto,
  selectedTokenAddress?: string,
): boolean => asset.tokenAddress.toLowerCase() !== selectedTokenAddress?.toLowerCase();

/**
 * Block explorer for the chain a card transaction settled on.
 *
 * Rain settles on Arbitrum and Wirex on Base, so the explorer has to follow the
 * transaction rather than being fixed — an Arbiscan link for a Base hash opens a
 * page saying the transaction does not exist, which reads as lost money.
 * Arbitrum stays the fallback: it is where every card transaction that predates
 * the `chain` field came from.
 */
export const cardTransactionExplorerUrl = (
  details: CryptoTransactionDetails | undefined,
): string | undefined => {
  const hash = details?.tx_hash;
  if (!hash) return undefined;

  switch (details?.chain?.toLowerCase()) {
    case 'base':
      return `https://basescan.org/tx/${hash}`;
    case 'base-sepolia':
    case 'basesepolia':
      return `https://sepolia.basescan.org/tx/${hash}`;
    default:
      return `https://arbiscan.io/tx/${hash}`;
  }
};

/** Keep on-chain details from the history when the detail response omits them. */
export const mergeCardTransactionDetails = (
  details: CardTransaction | null | undefined,
  history: CardTransaction | undefined,
): CardTransaction | undefined => {
  if (!details) return history;
  if (!history || history.id !== details.id) return details;

  return {
    ...details,
    // Keep the hash and its chain together: they must describe the same leg.
    crypto_transaction_details: details.crypto_transaction_details?.tx_hash
      ? details.crypto_transaction_details
      : (history.crypto_transaction_details ?? details.crypto_transaction_details),
    spend_details: details.spend_details ?? history.spend_details,
  };
};

/** Fuse — the only chain the soUSD sweep runs on. */
const FUSE_CHAIN_ID = 122;

/**
 * Explorer link for the soUSD sweep that funded a card transaction.
 *
 * Kept apart from {@link cardTransactionExplorerUrl}: that one links the issuer's
 * own on-chain leg, this one links ours, and for the same purchase they are on
 * different chains. An unrecognised chain returns nothing rather than guessing —
 * a link to the wrong explorer is worse than no link, because it renders as a
 * transaction that does not exist.
 */
export const cardSweepExplorerUrl = (details: CardSpendDetails | undefined): string | undefined => {
  const hash = details?.sweep_tx_hash;
  if (!hash) return undefined;
  // The backend sends the chain alongside the hash; tolerate its absence rather
  // than dropping the link, since Fuse is the only chain that produces one.
  const chainId = details?.chain_id ?? FUSE_CHAIN_ID;
  if (chainId !== FUSE_CHAIN_ID) return undefined;
  return `https://explorer.fuse.io/tx/${hash}`;
};

/** Base — where card refunds are paid from the Card Refund Payout Wallet. */
const BASE_CHAIN_ID = 8453;

/**
 * Explorer link for the transfer that paid a refund: USDC or EURC on Base, or
 * USDC.e on Fuse for refunds paid before the Base refund wallet.
 *
 * Its own helper rather than a second call to {@link cardSweepExplorerUrl} with
 * a different field: the two hashes point in opposite directions — one is money
 * we took, one is money we sent back — and a single helper reading whichever
 * field happened to be set is how a refund ends up rendered under a "Sweep"
 * label. An unrecognised chain returns nothing, for the same reason.
 */
export const cardRefundExplorerUrl = (
  refund: CardRefundDetails | undefined,
): string | undefined => {
  const hash = refund?.tx_hash;
  if (!hash) return undefined;
  switch (refund?.chain_id ?? FUSE_CHAIN_ID) {
    case FUSE_CHAIN_ID:
      return `https://explorer.fuse.io/tx/${hash}`;
    case BASE_CHAIN_ID:
      return `https://basescan.org/tx/${hash}`;
    default:
      return undefined;
  }
};

/** EURC is 6-decimal on Base. */
const EURC_DECIMALS = 6;

/**
 * What reached the Safe for a refund, formatted in the currency it was paid in:
 * euros for a EURC refund (a purchase paid in euros), dollars otherwise.
 *
 * The EURC figure is a token amount, so it is read with `parseUnits` and
 * rounded to the cent in bigint, half up: no float ever holds it. A refund
 * without one (anything paid before the Base refund wallet, or in USDC) keeps
 * the dollar figure it always showed.
 */
export const formatCardRefundPaid = (
  refund: CardRefundDetails,
  provider?: CardProvider | null,
): string => {
  const tokenAmount = refund.payout_token_amount?.trim();
  if (refund.payout_currency?.toUpperCase() === 'EUR' && tokenAmount) {
    try {
      const units = parseUnits(tokenAmount, EURC_DECIMALS);
      const negative = units < 0n;
      const magnitude = negative ? -units : units;
      const cents = (magnitude + 5_000n) / 10_000n;
      const value = `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`;
      return `${negative ? '-' : ''}${CURRENCY_SYMBOLS.EUR}${value}`;
    } catch {
      // Not a decimal string: fall through to the dollar figure rather than show nothing.
    }
  }
  return formatCardAmount(String(refund.paid_usd), provider, 'USD');
};

/**
 * Currencies that read better as a leading symbol. Deliberately short: anything
 * missing falls back to a trailing ISO code, which is how CHF and PLN are
 * written anyway, and is honest rather than wrong — Rain cards are USD, but a
 * Wirex card settles in whatever the merchant charged.
 */
export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  AUD: 'A$',
  CAD: 'C$',
  NZD: 'NZ$',
};

/**
 * Format card transaction amount with proper sign and currency symbol.
 *
 * `currency` is optional and defaults to dollars, because that is what every
 * Rain and Bridge card is denominated in and what every existing caller assumed.
 * Pass the transaction's own currency for issuers that are not USD-only:
 * a €50 Wirex purchase rendered as "$50.00" is not a formatting nit, it is the
 * wrong number.
 */
export const formatCardAmount = (
  amount: string,
  provider?: CardProvider | null,
  currency?: string,
): string => {
  const numAmount = normalizeCardAmount(amount, provider);
  const sign = numAmount >= 0 ? '' : '-';
  const value = Math.abs(numAmount).toFixed(2);
  const code = currency?.trim().toUpperCase();

  // Only a three-letter ISO code is treated as a currency. The same field also
  // carries token symbols on crypto funding rows ("usdc"), and those are already
  // dollar-denominated 1:1 — rendering them as "50.00 USDC" would change how
  // every existing Rain and Bridge row reads for no gain.
  if (!code || !/^[A-Z]{3}$/.test(code)) return `${sign}$${value}`;

  const symbol = CURRENCY_SYMBOLS[code];
  // Unknown code goes after the number ("-12.34 SEK"): an unfamiliar symbol
  // glued to the front reads as part of the figure.
  return symbol ? `${sign}${symbol}${value}` : `${sign}${value} ${code}`;
};

/**
 * Whether a card transaction took money from the cardholder.
 *
 * The stored sign is the ledger's, not the reader's: both issuers record a debit
 * as positive and a credit as negative (see `mapWirexActivityToCardTransaction`,
 * which says so explicitly and matches Rain). A statement reads the other way
 * round — a purchase is money gone — so `transaction.amount` should never go
 * through {@link formatCardAmount} and straight onto the screen.
 *
 * An unparseable amount counts as outgoing. Card rows are overwhelmingly
 * purchases, and a purchase missing its minus reads as a credit the user never
 * received, which is the worse of the two mistakes.
 */
export const isOutgoingCardTransaction = (transaction: Pick<CardTransaction, 'amount'>): boolean =>
  !(parseFloat(transaction.amount) < 0);

type RefundLink = Pick<CardTransaction, 'category' | 'related_transaction_ids'>;

/**
 * The purchase a refund row gave money back for, when the issuer says which.
 *
 * Wirex puts a refund on the purchase's own activity rather than sending one of
 * its own. The backend splits it into a refund row and links the two through
 * `related_transaction_ids` (see `toWirexCardHistoryRows` there).
 */
export const getRefundedPurchaseId = (transaction: RefundLink): string | undefined =>
  transaction.category === CardTransactionCategory.REFUND
    ? transaction.related_transaction_ids?.[0] || undefined
    : undefined;

/** The refund row that gave money back for this purchase, when there is one. */
export const getPurchaseRefundId = (
  transaction: RefundLink & Pick<CardTransaction, 'refunded_amount'>,
): string | undefined =>
  transaction.category === CardTransactionCategory.PURCHASE && transaction.refunded_amount
    ? transaction.related_transaction_ids?.[0] || undefined
    : undefined;

/**
 * The chip that says money came back: "Refund" on a refund row, "Refunded" or
 * "Partially refunded" on the purchase it was for. Undefined for anything else.
 *
 * A purchase linked to its refund row carries the full charge in `amount`. One
 * that is not (a backend from before the split) carries what was left after the
 * refund, so the charge is that plus the refund.
 */
export const getCardRefundLabel = (
  transaction: RefundLink & Pick<CardTransaction, 'amount' | 'refunded_amount'>,
): string | undefined => {
  if (transaction.category === CardTransactionCategory.REFUND) return 'Refund';

  const refunded = Math.abs(parseFloat(transaction.refunded_amount ?? ''));
  if (!refunded) return undefined;

  const amount = Math.abs(parseFloat(transaction.amount)) || 0;
  const charged = getPurchaseRefundId(transaction) ? amount : amount + refunded;

  // Half a cent of slack, for figures that were rounded on their way here.
  return refunded >= charged - 0.005 ? 'Refunded' : 'Partially refunded';
};

/**
 * A figure belonging to a card transaction, signed the way the cardholder reads
 * it: what the card spent carries a minus, what came back a plus.
 *
 * Direction comes in as a flag rather than being re-derived from `amount`,
 * because the figure being formatted is not always the one carrying the sign —
 * the dollar equivalent of a foreign charge is stored unsigned and has to follow
 * the charge it converts.
 *
 * Zero gets no sign: "-$0.00" reads as a rounding bug rather than as a
 * transaction that moved nothing.
 */
export const formatCardTransactionAmount = (
  amount: string,
  isOutgoing: boolean,
  provider?: CardProvider | null,
  currency?: string,
): string => {
  const magnitude = Math.abs(parseFloat(amount));
  // Formatted from the magnitude, so `formatCardAmount`'s own leading "-" on a
  // negative input cannot collide with the sign chosen here.
  const formatted = formatCardAmount(
    Number.isFinite(magnitude) ? magnitude.toString() : amount,
    provider,
    currency,
  );

  if (!magnitude) return formatted;

  return `${isOutgoing ? '-' : '+'}${formatted}`;
};

/**
 * Format card transaction amount with currency code and +/- sign.
 */
export const formatCardAmountWithCurrency = (
  amount: string,
  currency: string,
  provider?: CardProvider | null,
): string => {
  const numAmount = normalizeCardAmount(amount, provider);
  return `${numAmount >= 0 ? '+' : ''}${numAmount.toFixed(2)} ${currency.toUpperCase()}`;
};

// Statuses that should display cashback UI
const VISIBLE_CASHBACK_STATUSES: CashbackStatus[] = [
  CashbackStatus.Paid,
  CashbackStatus.Escrowed,
  CashbackStatus.Pending,
  // Visible on purpose: a purchase the programme excludes is worth stating, or
  // the receipt looks the same as one whose cashback has not arrived yet.
  CashbackStatus.Ineligible,
];

// Statuses that indicate cashback is still pending
const PENDING_CASHBACK_STATUSES: CashbackStatus[] = [
  CashbackStatus.Escrowed,
  CashbackStatus.Pending,
];

/** The currency a cashback row is earned and paid in. Rows without one are USD. */
export const getCashbackCurrency = (cashback: Pick<Cashback, 'currency'>): CashbackCurrency =>
  cashback.currency === 'EUR' ? 'EUR' : 'USD';

/** A cashback row's figure, in the row's own currency. */
export interface CashbackValue {
  /**
   * The payout (token amount × its rate at payout) once one is recorded, otherwise the
   * backend's projection. Undefined, NaN or ≤ 0 when the row carries no usable figure —
   * callers decide what that means for them.
   */
  value: number | undefined;
  currency: CashbackCurrency;
  /** No payout amount is recorded yet, so `value` is the projection. */
  isProjected: boolean;
}

/**
 * What one cashback row is worth, in its own currency — the single place that knows which
 * fields carry it. A EUR row is valued in euros (soEUR × its EUR rate, or `projectedEurValue`)
 * and never converted to dollars; a USD row as it always was (soUSD × its USD rate, the legacy
 * FUSE price for pre-migration rows, or `projectedUsdValue`).
 */
export const getCashbackValue = (cashback: Cashback): CashbackValue => {
  if (getCashbackCurrency(cashback) === 'EUR') {
    if (!cashback.soEurAmount) {
      return { value: cashback.projectedEurValue, currency: 'EUR', isProjected: true };
    }
    return {
      value: parseFloat(cashback.soEurAmount) * parseFloat(cashback.soEurRate || '0'),
      currency: 'EUR',
      isProjected: false,
    };
  }

  // New cashbacks carry soUsdAmount; pre-migration ones carry the legacy
  // fuseAmount. Neither is written until the escrow matures.
  const { soUsdAmount, fuseAmount } = cashback;
  if (!soUsdAmount && !fuseAmount) {
    return { value: cashback.projectedUsdValue, currency: 'USD', isProjected: true };
  }

  // USD value = token amount × its USD rate. soUSD uses soUsdRate (USD per
  // share); legacy FUSE cashbacks use fuseUsdPrice.
  const tokenAmount = soUsdAmount ?? fuseAmount ?? '0';
  const usdRate = soUsdAmount ? cashback.soUsdRate : cashback.fuseUsdPrice;
  return {
    value: parseFloat(tokenAmount) * parseFloat(usdRate || '0'),
    currency: 'USD',
    isProjected: false,
  };
};

/** "+$5.77" / "+€5.77", or null when there is no positive figure worth printing. */
const formatCashbackAmount = (
  value: number | undefined,
  currency: CashbackCurrency,
): string | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? `+${CURRENCY_SYMBOLS[currency]}${value.toFixed(2)}`
    : null;

/**
 * Get cashback info for a transaction
 * @param transactionId - The card transaction ID
 * @param cashbacks - Array of cashback records
 * @returns CashbackInfo object with amount and pending status, or null if no valid cashback
 */
export const getCashbackAmount = (
  transactionId: string,
  cashbacks: Cashback[] | undefined,
): CashbackInfo | null => {
  if (!cashbacks) return null;

  const cashback = cashbacks.find(cb => cb.transactionId === transactionId);

  if (!cashback) {
    return null;
  }

  // Only show cashback for Paid, Escrowed, or Pending statuses
  if (!VISIBLE_CASHBACK_STATUSES.includes(cashback.status)) {
    return null;
  }

  // Which programme paid the row, carried through every branch below so the
  // receipt can name subscription cashback as such. A charge earns the tier rate
  // or the subscription perk, never both, so this labels the one row rather than
  // implying a second is missing. Rows written before the field existed are all
  // regular cashback.
  const subscription =
    cashback.type === CashbackType.SubscriptionDiscount
      ? {
          isSubscriptionDiscount: true,
          subscriptionCategory: cashback.subscriptionCategory,
        }
      : {};

  // Excluded by merchant category. There is no amount and none is coming, so
  // this returns before every branch that reaches for a figure or a projection.
  if (cashback.status === CashbackStatus.Ineligible) {
    return {
      amount: null,
      isPending: false,
      isEscrowed: false,
      isPaid: false,
      isIneligible: true,
      ...subscription,
    };
  }

  const isPending = PENDING_CASHBACK_STATUSES.includes(cashback.status);
  const isEscrowed = cashback.status === CashbackStatus.Escrowed;

  // In the row's own currency: a euro row reads "+€", never a converted "+$".
  const { value: amount, currency, isProjected } = getCashbackValue(cashback);

  if (isProjected) {
    // Nothing has been paid yet, so the figure is the backend's projection of
    // what this purchase will earn — which is the whole point of showing it
    // here, on the day of the purchase rather than a fortnight later. A backend
    // that sends no projection leaves the amount null and the surface names the
    // status instead.
    return {
      amount: formatCashbackAmount(amount, currency),
      isPending: true,
      isEscrowed,
      isPaid: false,
      isIneligible: false,
      payoutAt: cashback.payoutAt,
      ...subscription,
    };
  }

  if (amount === undefined || isNaN(amount) || amount <= 0) {
    return null;
  }

  return {
    amount: formatCashbackAmount(amount, currency),
    isPending,
    isEscrowed,
    isPaid: cashback.status === CashbackStatus.Paid,
    isIneligible: false,
    payoutAt: cashback.payoutAt,
    ...subscription,
  };
};

/** Tier key → the name the user sees on the tier screen. */
const TIER_LABELS: Record<string, string> = {
  core: 'Core',
  prime: 'Prime',
  ultra: 'Ultra',
};

/** Fee statuses where the charge has not landed yet but is still owed. */
const PENDING_FEE_STATUSES: string[] = [CardFeeStatus.Pending, CardFeeStatus.Failed];

/**
 * A fee fraction as display copy: 0.0099 → "0.99%", 0.005 → "0.5%".
 * Trailing zeros are trimmed so a round rate doesn't read as "0.50%".
 */
export const formatCardFeeRate = (percentage: number): string => {
  if (!Number.isFinite(percentage) || percentage <= 0) return '';
  return `${Number((percentage * 100).toFixed(2))}%`;
};

/**
 * The fee to show on a card transaction, or null when there's nothing to say.
 *
 * A transaction carries at most one fee today (FX on a converted purchase), but
 * the API returns a list, so the largest charged fee wins and a waived one is
 * only shown when nothing was actually charged. That ordering matters: a user
 * looking at a receipt wants to see what they paid first, and what they didn't
 * pay second.
 *
 * A fee that failed still shows: the retry will move their balance, so the
 * receipt should already say the fee is owed rather than appear to change later.
 * A fee waived because the program is switched off shows nothing at all — that
 * is our configuration, not a benefit the user earned.
 */
export const getCardFeeInfo = (transaction: Pick<CardTransaction, 'fees'>): CardFeeInfo | null => {
  const fees = transaction.fees;
  if (!fees?.length) return null;

  const charged = fees
    .filter(fee => !isWaivedFee(fee) && parseFloat(fee.amount) > 0)
    .sort((a, b) => parseFloat(b.amount) - parseFloat(a.amount));

  if (charged.length > 0) {
    const fee = charged[0];
    return {
      amount: `-$${parseFloat(fee.amount).toFixed(2)}`,
      label: fee.label,
      isWaived: false,
      isPending: PENDING_FEE_STATUSES.includes(fee.status),
      rate: formatCardFeeRate(fee.percentage),
    };
  }

  // Nothing charged: surface the tier benefit, but only when the tier is what
  // earned it. "Disabled" means we haven't launched the fee, which is not news.
  const earned = fees.find(fee => fee.waive_reason === CardFeeWaiveReason.TierFree);
  if (!earned) return null;

  const tierLabel = TIER_LABELS[earned.tier];

  return {
    amount: 'Free',
    label: earned.label,
    isWaived: true,
    isPending: false,
    rate: '',
    waivedNote: tierLabel ? `Waived on ${tierLabel}` : 'Waived',
  };
};

/**
 * The fee taken together with a purchase, if it was charged one: the card payment
 * fee, or the credit fee in its place. A purchase never pays both.
 */
export const getPurchaseFee = (
  transaction: Pick<CardTransaction, 'fees'>,
): CardTransactionFee | undefined =>
  transaction.fees?.find(
    fee =>
      (fee.category === CardFeeCategory.CREDIT_SPEND ||
        fee.category === CardFeeCategory.CARD_SPEND) &&
      !isWaivedFee(fee) &&
      parseFloat(fee.amount) > 0,
  );

const isWaivedFee = (fee: CardTransactionFee): boolean => fee.status === CardFeeStatus.Waived;

/**
 * Whether a failed unfreeze was refused because Solid, not the cardholder,
 * froze the card. `unfreezeCard` throws the raw `Response`, so its body is read
 * here; a clone is read so the caller can still consume the original.
 */
export const isCardFrozenBySolidError = async (error: unknown): Promise<boolean> => {
  if (typeof Response !== 'undefined' && error instanceof Response) {
    if (error.status !== 403) return false;
    try {
      const body = (await error.clone().json()) as { code?: unknown } | null;
      return body?.code === CARD_FROZEN_BY_SOLID_CODE;
    } catch {
      return false;
    }
  }
  return (error as { code?: unknown } | null)?.code === CARD_FROZEN_BY_SOLID_CODE;
};
