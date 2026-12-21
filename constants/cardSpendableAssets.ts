import { zeroAddress } from 'viem';
import { base, fuse } from 'viem/chains';

import { USDC_STARGATE, USDT_STARGATE } from '@/constants/addresses';
import { BRIDGE_TOKENS, EURC_TOKENS } from '@/constants/bridge';
import { getStockVaultByShareAddress, getStockVaultByStockAddress } from '@/constants/stockVaults';
import { WALLET_DEPOSIT_TOKENS } from '@/constants/walletDepositTokens';
import { ADDRESSES } from '@/lib/config';
import { isSoBtcConfigured, SOBTC_ADDRESSES } from '@/lib/soBtc';

/**
 * One asset a card is allowed to spend.
 *
 * Matched against the Safe's token balances: by ticker, and by address when one is
 * given. `useBalances` already prices every holding, and it prices soUSD off the
 * vault's own share rate — the same source the Savings figure uses — so the two agree
 * rather than drifting by a price feed.
 */
export interface CardSpendableAsset {
  /**
   * Ticker as it appears in wallet balances ("soUSD", "USDC").
   *
   * Optional, and ignored entirely when {@link addresses} is set — see there. Use it
   * alone only for an asset the card can spend wherever it is held.
   */
  symbol?: string;
  /**
   * Chains the card can reach this asset on. Omit for "wherever the Safe holds it";
   * list them when the settlement mechanism is chain-bound, as the Safe debit is.
   */
  chainIds?: number[];
  /**
   * Exact contract addresses, lower-cased. **Decisive when set: `symbol` is not
   * checked at all.**
   *
   * Two independent reasons, and each one alone would justify it.
   *
   * Over-reporting: Fuse carries several contracts per stablecoin ticker — bridged,
   * legacy, pegswapped — and `SolidCashModule` allowlists exactly one of each. A
   * ticker match would count a legacy holding the card cannot reach, quoting spending
   * power that then declines at the terminal.
   *
   * Under-reporting: the ticker in wallet balances is whatever the indexer says, not
   * the address. Blockscout reports this USDC as `USDC.E`, and it only reads as "USDC"
   * because `useBalances` happens to carry a `'USDC.E' -> 'USDC'` normalisation whose
   * key matches that exact casing. A rename upstream, or a token whose casing the map
   * does not cover, would silently drop the asset from this row — and a *missing*
   * asset is the harder failure to notice, because nothing looks broken.
   *
   * The address is what the on-chain allowlist is keyed on, so matching it is matching
   * the actual contract. soUSD carries one too even though its ticker is unambiguous:
   * `ADDRESSES.fuse.vault` is environment-specific, and pinning it keeps a staging
   * build from counting the production vault or vice versa.
   */
  addresses?: string[];
  /**
   * A limit on which purchases this asset pays for, for the tooltip — "for euro purchases".
   *
   * Only for an asset the card draws on conditionally. EURC on Base pays euro purchases only:
   * anything else is routed to Fuse, so without this the sentence would promise the user their
   * EURC covers a purchase in dollars.
   */
  qualifier?: string;
}

/**
 * What a card with no balance of its own can spend, and therefore what the
 * "Spendable" row in the home balance breakdown adds up.
 *
 * USDC, USDT and soUSD on Fuse, in the order the backend actually draws from them.
 * A Wirex purchase is paid by Wirex out of its own Master Account and reimbursed by
 * debiting the user's Safe through `SolidCashModule` at settlement, so an asset held
 * where no module can reach it is deliberately left out — counting it would show the
 * user spending power they do not have. What the Base module spends (soUSD, soETH,
 * soEUR, EURC, the stables and the crypto collateral) is added once Base spending is
 * enabled — see {@link baseSpendableAssets}.
 *
 * This list must stay in step with the module's on-chain allowlist, which is admin
 * configuration rather than a deploy. An asset allowlisted on-chain but missing here
 * is merely under-reported; an asset listed here but *not* allowlisted on-chain is
 * over-reported, and that one is a decline the user cannot explain — so when the two
 * disagree, err on leaving an entry out.
 */
export const CARD_SPENDABLE_ASSETS: CardSpendableAsset[] = [
  // `symbol` here is documentation only — `addresses` is what actually matches.
  { symbol: 'USDC', chainIds: [fuse.id], addresses: [USDC_STARGATE.toLowerCase()] },
  { symbol: 'USDT', chainIds: [fuse.id], addresses: [USDT_STARGATE.toLowerCase()] },
  { symbol: 'soUSD', chainIds: [fuse.id], addresses: [ADDRESSES.fuse.vault.toLowerCase()] },
];

/**
 * EURC on Base, for a cardholder who has enabled euro spending.
 *
 * Not in {@link CARD_SPENDABLE_ASSETS}, because it is not spendable for everyone: the Base
 * instance has to be enabled first, and until it is, counting EURC would quote spending power
 * the card declines. `cardSpendableAssetsFor` adds it once the backend records the enablement.
 *
 * The address is passed in rather than read from config, so the backend's allowlist for the
 * instance decides it — the same reason every entry above is matched on address.
 */
export const baseEurcSpendableAsset = (addresses: string[]): CardSpendableAsset => ({
  symbol: 'EURC',
  chainIds: [base.id],
  addresses: addresses.map(address => address.toLowerCase()),
  qualifier: 'for euro purchases',
});

/** Coinbase's wrapped ZEC on Base. Not in the deposit token table, which takes ZEC on BSC. */
const BASE_CBZEC = '0xb2000000000000000000008501b13360000cb2ec';

/** WBTC on Base (the LayerZero OFT). Retired from the deposit token table, still card-spendable. */
const BASE_WBTC = '0x0555e30da8f98308edb960aa94c0db47230d2b9c';

/** A configured Base vault share, lowercased; undefined in a build without that vault. */
const baseShare = (address: string): string | undefined =>
  address === zeroAddress ? undefined : address.toLowerCase();

/**
 * A Base spend token's ticker, from its address: soEUR, soUSD, soETH and soBTC by this build's
 * vaults (soUSD, soETH and soBTC deposited on Base keep their shares there), EURC by the bridge
 * config's Base EURC, cbZEC and WBTC by the addresses above, the rest — USDC, USDT, cbBTC, WETH, SOL, AAVE — by the
 * deposit token table, which already holds each one's Base contract. EURC is matched directly
 * rather than through that table because it is the one that carries the euro qualifier.
 * `undefined` for an address this build cannot name.
 */
const baseTokenSymbol = (address: string): string | undefined => {
  if (address === ADDRESSES.base.soEurcVault.toLowerCase()) return 'soEUR';
  if (address === baseShare(ADDRESSES.base.vault)) return 'soUSD';
  if (address === baseShare(ADDRESSES.base.soEthVault)) return 'soETH';
  if (isSoBtcConfigured && address === baseShare(SOBTC_ADDRESSES.base.vault)) return 'soBTC';
  if (address === EURC_TOKENS[base.id]?.address.toLowerCase()) return 'EURC';
  if (address === BASE_CBZEC) return 'cbZEC';
  if (address === BASE_WBTC) return 'WBTC';
  // The stocks (AAPLc) and their Stock Yield shares (soAAPL). Only a v3 Safe's list names them.
  const share = getStockVaultByShareAddress(address);
  if (share) return share.shareSymbol;
  const stock = getStockVaultByStockAddress(address);
  if (stock) return stock.stockToken.symbol;
  return WALLET_DEPOSIT_TOKENS.find(token => token.contracts[base.id]?.toLowerCase() === address)
    ?.symbol;
};

/**
 * Everything the Base instance spends, one named entry per token, in the backend's draw order.
 *
 * The backend serves the instance's spend tokens as one list. This used to name soEUR and file
 * every other address under EURC, which held while EURC and soEUR were all Base spent — with USDC,
 * USDT and the crypto collateral on the list it would have called all of them "EURC for euro
 * purchases". Each is now named by its own address, and one this build cannot name is left out:
 * the rule at the top of this file, that an asset over-reported is a decline the user cannot
 * explain while one under-reported is merely missing from the figure.
 */
export const baseSpendableAssets = (addresses: string[]): CardSpendableAsset[] =>
  addresses.flatMap((raw): CardSpendableAsset[] => {
    const address = raw.toLowerCase();
    const symbol = baseTokenSymbol(address);
    if (!symbol) return [];
    if (symbol === 'EURC') return [baseEurcSpendableAsset([address])];

    return [
      {
        symbol,
        chainIds: [base.id],
        addresses: [address],
        ...(symbol === 'soEUR' && { qualifier: 'for euro purchases' }),
      },
    ];
  });

const joinWithAnd = (items: string[]): string =>
  items.length <= 1
    ? (items[0] ?? '')
    : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;

/**
 * The spendable set in words, for the "Spendable" tooltip — "USDC, USDT and soUSD
 * on Fuse".
 *
 * Derived from {@link CARD_SPENDABLE_ASSETS} rather than written out, because a
 * hardcoded sentence beside a list that is expected to change is a sentence that
 * will eventually name an asset the card cannot reach. That is the same
 * over-reporting failure the list's own doc warns about, just in prose: the user
 * is told they can spend something, and the terminal disagrees.
 *
 * Grouped by network, so a list spanning two chains still says where each asset is
 * spent from — "USDC, USDT and soUSD on Fuse and EURC on Base for euro purchases".
 * An entry with no `chainIds`, or with more than one, contributes its symbol and no
 * network clause: the settlement mechanism is chain-bound, so such an entry would be
 * a change worth writing copy for rather than one to interpolate blindly.
 */
export const describeCardSpendableAssets = (
  assets: CardSpendableAsset[] = CARD_SPENDABLE_ASSETS,
): string => {
  const groups = new Map<string, { symbols: string[]; chainName?: string; qualifier?: string }>();

  for (const asset of assets) {
    if (!asset.symbol) continue;

    const chainId = asset.chainIds?.length === 1 ? asset.chainIds[0] : undefined;
    const key = `${chainId ?? ''}|${asset.qualifier ?? ''}`;
    const group = groups.get(key) ?? {
      symbols: [],
      chainName: chainId !== undefined ? BRIDGE_TOKENS[chainId]?.name : undefined,
      qualifier: asset.qualifier,
    };

    group.symbols.push(asset.symbol);
    groups.set(key, group);
  }

  return joinWithAnd(
    [...groups.values()].map(group =>
      [joinWithAnd(group.symbols), group.chainName && `on ${group.chainName}`, group.qualifier]
        .filter(Boolean)
        .join(' '),
    ),
  );
};
