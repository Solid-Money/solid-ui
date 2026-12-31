import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { CreditCard } from 'lucide-react-native';

import FundExternalWallet from '@/assets/images/fund-external-wallet';
import FundMoveSavings from '@/assets/images/fund-move-savings';
import CardFundGroup from '@/components/Card/CardFund/CardFundGroup';
import CardFundRow from '@/components/Card/CardFund/CardFundRow';
import {
  CARD_FUND_CASH_DEPOSIT_VISIBLE_ROWS,
  CARD_FUND_MOVE_COPY,
  CARD_FUND_TOKENS,
  CARD_FUND_USD_ICON,
  CardFundSections,
  CardFundToken,
  getCardFundCryptoRows,
  getCardFundNetworkChips,
  getCardFundRoutesTooltip,
  getCardFundTokenIcon,
  RAIN_CARD_FUND_SECTIONS,
} from '@/components/Card/CardFund/constants';
import {
  CARD_FUND_LOCAL_CURRENCIES,
  getCardFundLocalPaymentMethods,
} from '@/components/Card/CardFund/localCurrencies';
import { getUsdMethodChips } from '@/components/DepositOption/DepositUsdOptions';
import NeedHelp from '@/components/NeedHelp';
import WalletTopUpIcon from '@/components/WalletTopUp/WalletTopUpIcon';
import { useOfferedRhinoDepositAssets } from '@/hooks/useRhinoDepositAssets';
import { useTransfiCountryAvailability } from '@/hooks/useTransfiCountryAvailability';
import { getWalletTopUpRowCopy } from '@/lib/walletTopUp';

import type { WalletTopUpMethod } from '@/lib/types/wallet-topup';

const TOKEN_ICON_SIZE = 36;
const TOKEN_ICON_STYLE = {
  width: TOKEN_ICON_SIZE,
  height: TOKEN_ICON_SIZE,
  borderRadius: TOKEN_ICON_SIZE / 2,
};

type CardFundOptionsProps = {
  /**
   * Token picked for the direct-deposit flow: a stablecoin (USDC / USDT /
   * EURC), or crypto sold for USDC on the way (BTC).
   */
  onTokenPress: (symbol: string) => void;
  /**
   * The stablecoin rows, in display order. Defaults to the dollar stablecoins
   * both issuers take; the Wirex flow adds EURC.
   */
  tokens?: CardFundToken[];
  onMoveFromSavingsPress?: () => void;
  onExternalWalletPress?: () => void;
  /**
   * USD — opens its methods: the virtual account (ACH / Wire), Credit card,
   * and Cash App where it is offered.
   */
  onUsdPress?: () => void;
  /**
   * Whether USD's methods include Cash App, so the USD row's chips name it.
   * The Cash App row itself is on the host's USD step, beside Credit card.
   */
  isCashAppAvailable?: boolean;
  /**
   * Whether USD's methods include Credit card (Onramper — whitelisted users
   * only), so the USD row's chips name it.
   */
  isCreditCardAvailable?: boolean;
  /**
   * A local currency (BRL, BDT…) — opens the buy-crypto onramp for it. Omit to
   * hide the local-currency rows entirely.
   */
  onLocalCurrencyPress?: (code: string) => void;
  /**
   * Opens Onramper's hosted widget. Omit to hide the row — the funding modals
   * opt in individually, as they do for the local-currency rows.
   */
  onBuyCryptoPress?: () => void;
  /**
   * The Apple Pay / Google Pay top-up row, after the cash deposits. Pass it only once
   * `useCanWalletTopUp` says to show it; like the local currencies, it also needs
   * its section on (`walletTopUp`), which only Wirex has.
   */
  walletTopUp?: { method: WalletTopUpMethod; needsCard: boolean; onPress: () => void };
  isExternalWalletLoading?: boolean;
  /**
   * Which groups this issuer offers. Defaults to the full Rain set, so the
   * screen is unchanged for every caller that predates the Wirex flow.
   */
  sections?: CardFundSections;
  /**
   * Wording for the "move from Solid" row. Defaults to Rain's, which names
   * savings — see {@link CARD_FUND_MOVE_COPY} for why Wirex's does not.
   */
  moveFromSolidCopy?: { title: string; subtitle: string };
};

/** Step 1 of the card funding flow — "Fund your card". */
const CardFundOptions = ({
  onTokenPress,
  tokens = CARD_FUND_TOKENS,
  onMoveFromSavingsPress,
  onExternalWalletPress,
  onUsdPress,
  isCashAppAvailable = false,
  isCreditCardAvailable = false,
  onLocalCurrencyPress,
  onBuyCryptoPress,
  walletTopUp,
  isExternalWalletLoading,
  sections = RAIN_CARD_FUND_SECTIONS,
  moveFromSolidCopy = CARD_FUND_MOVE_COPY.rain,
}: CardFundOptionsProps) => {
  // A local-currency row still needs its handler, so the section flag and the
  // callback both have to be present — the callback alone is how the Rain
  // desktop/mobile modals have always hidden these rows.
  // The local currencies are TransFi's, which refuses some countries outright.
  const { isAvailable: isTransfiAvailable } = useTransfiCountryAvailability();
  const showLocalCurrencies =
    sections.localCurrencies && !!onLocalCurrencyPress && isTransfiAvailable;
  const showCashDeposit = sections.cashDeposit || showLocalCurrencies;
  const showOther = sections.moveFromSolid || sections.externalWallet || !!onBuyCryptoPress;
  // Only what rhino.fi takes to the card from somewhere.
  const rhino = useOfferedRhinoDepositAssets();
  const cryptoRows = sections.crypto ? getCardFundCryptoRows(rhino) : [];
  const walletTopUpRow = sections.walletTopUp ? walletTopUp : undefined;
  const walletTopUpCopy = walletTopUpRow
    ? getWalletTopUpRowCopy(walletTopUpRow.method, walletTopUpRow.needsCard)
    : undefined;

  return (
    <View className="gap-y-8">
      {sections.stablecoins ? (
        <CardFundGroup
          label="Stablecoins"
          labelTooltip={getCardFundRoutesTooltip(tokens.map(token => token.symbol))}
          labelTooltipContext="card_fund_supported_routes"
        >
          {tokens.map(token => (
            <CardFundRow
              key={token.symbol}
              icon={<Image source={token.icon} style={TOKEN_ICON_STYLE} contentFit="cover" />}
              title={token.symbol}
              chips={getCardFundNetworkChips(token.symbol)}
              onPress={() => onTokenPress(token.symbol)}
            />
          ))}
        </CardFundGroup>
      ) : null}

      {cryptoRows.length ? (
        <CardFundGroup
          label="Crypto"
          labelTooltip="Sold for USDC on the way to your card, at the market rate when your deposit confirms."
          labelTooltipContext="card_fund_crypto"
        >
          {cryptoRows.map(row => (
            <CardFundRow
              key={row.symbol}
              icon={
                <Image
                  source={getCardFundTokenIcon(row.symbol)}
                  style={TOKEN_ICON_STYLE}
                  contentFit="cover"
                />
              }
              title={row.symbol}
              chips={row.networks}
              onPress={() => onTokenPress(row.symbol)}
            />
          ))}
        </CardFundGroup>
      ) : null}

      {showCashDeposit ? (
        <CardFundGroup label="Cash deposit" maxVisibleRows={CARD_FUND_CASH_DEPOSIT_VISIBLE_ROWS}>
          {sections.cashDeposit ? (
            <CardFundRow
              icon={
                <Image source={CARD_FUND_USD_ICON} style={TOKEN_ICON_STYLE} contentFit="cover" />
              }
              title="USD"
              chips={getUsdMethodChips({
                hasCreditCard: isCreditCardAvailable,
                hasCashApp: isCashAppAvailable,
              })}
              onPress={onUsdPress}
            />
          ) : null}
          {showLocalCurrencies
            ? CARD_FUND_LOCAL_CURRENCIES.map(currency => (
                <CardFundRow
                  key={currency.code}
                  icon={currency.icon}
                  title={currency.code}
                  chips={getCardFundLocalPaymentMethods(currency.code)}
                  onPress={() => onLocalCurrencyPress?.(currency.code)}
                />
              ))
            : null}
        </CardFundGroup>
      ) : null}

      {/* After every other way to add money, above moving what is already in
          Solid: a card payment through Wirex is the likeliest to be declined. */}
      {walletTopUpRow && walletTopUpCopy ? (
        <CardFundGroup>
          <CardFundRow
            icon={<WalletTopUpIcon method={walletTopUpRow.method} size={TOKEN_ICON_SIZE} />}
            title={walletTopUpCopy.title}
            subtitle={walletTopUpCopy.subtitle}
            onPress={walletTopUpRow.onPress}
          />
        </CardFundGroup>
      ) : null}

      {showOther ? (
        <CardFundGroup label="Other">
          {sections.moveFromSolid ? (
            <CardFundRow
              icon={<FundMoveSavings width={22} height={25} />}
              title={moveFromSolidCopy.title}
              subtitle={moveFromSolidCopy.subtitle}
              onPress={onMoveFromSavingsPress}
            />
          ) : null}
          {sections.externalWallet ? (
            <CardFundRow
              icon={<FundExternalWallet width={26} height={26} />}
              title="Deposit from an external wallet"
              subtitle="Send USDC from any supported network"
              onPress={onExternalWalletPress}
              isLoading={isExternalWalletLoading}
            />
          ) : null}
          {onBuyCryptoPress ? (
            <CardFundRow
              icon={<CreditCard color="white" size={22} strokeWidth={1.5} />}
              title="Buy crypto"
              subtitle="Card, Apple Pay, Google Pay and more"
              onPress={onBuyCryptoPress}
            />
          ) : null}
        </CardFundGroup>
      ) : null}

      <View className="items-center">
        <NeedHelp />
      </View>
    </View>
  );
};

export default CardFundOptions;
