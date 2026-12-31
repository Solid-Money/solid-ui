import { ActivityIndicator, Pressable, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useQuery } from '@tanstack/react-query';
import { formatUnits, parseUnits } from 'viem';

import { formatAiApiUsd } from '@/components/AiApi/aiApiFormat';
import { formatAiApiAmount } from '@/components/AiApi/aiApiPage';
import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import { Problem, Submit } from '@/components/AiApi/AiKeySheets';
import {
  BonusCard,
  BonusLine,
  firstTopUpBonusOn,
  firstTopUpBonusOnDeposit,
} from '@/components/AiApi/keyFirst/FirstTopUpBonus';
import { Text } from '@/components/ui/text';
import { fetchTokenPricesBySymbol } from '@/lib/api';
import {
  type AiCryptoAddress,
  type AiCryptoCoin,
  type AiCryptoDeposit,
  type AiCryptoNetwork,
  type AiFirstTopUpBonus,
  fetchAiCryptoCoins,
} from '@/lib/api/ai-key';
import { type AssetPath } from '@/lib/assets';
import { eclipseAddress } from '@/lib/utils';

import {
  CopyField,
  InfoCard,
  InfoRow,
  Label,
  OptionRow,
  ProgressRow,
  SheetImage,
  StepTitle,
  Waiting,
} from './TopUpParts';

const COIN_ICONS: Record<string, AssetPath> = {
  USDC: 'images/ai-api/pay/usdc.svg',
  USDT: 'images/ai-api/pay/usdt.svg',
  ETH: 'images/ai-api/pay/eth.svg',
  BTC: 'images/ai-api/pay/btc.svg',
};
const NETWORK_ICONS: Record<string, AssetPath> = {
  BASE: 'images/ai-api/pay/base.svg',
  MATIC_POS: 'images/ai-api/pay/polygon.svg',
  BINANCE: 'images/ai-api/pay/bnb.svg',
  ETHEREUM: 'images/ai-api/pay/ethereum.svg',
  SOLANA: 'images/ai-api/pay/sol.svg',
  BITCOIN: 'images/ai-api/pay/btc.svg',
};
/** Worth a dollar each, so the amount is known without a price. */
const STABLE = ['USDC', 'USDT'];
/** Decimals worth typing by hand. */
const DECIMALS: Record<string, number> = { ETH: 5, BTC: 6 };
const PRICE_DECIMALS = 8;
/** Per cent. A price moves between sending and arriving; what isn't needed is credited too. */
const PRICE_ROOM = 102n;
/** Dollars with that room, in units of 0.0001. */
const withRoom = (amountUsd: number) => parseUnits(amountUsd.toFixed(2), 2) * PRICE_ROOM;

const wholeUsd = (usd: number) => `$${usd}`;

/** How long a payment takes to be added, by the network's name or id. */
export const paymentTime = (network: string) =>
  /^bitcoin$/i.test(network) ? 'about 30 minutes' : 'about 3 minutes';

export const useAiCryptoCoins = (enabled: boolean) =>
  useQuery({
    queryKey: ['ai-key-coins'],
    enabled,
    queryFn: fetchAiCryptoCoins,
    staleTime: 5 * 60_000,
    retry: 1,
  });

/** What to send for `amountUsd`: null until the price is known, or when it can't be. */
export const useCoinAmount = (symbol: string, amountUsd: number) => {
  const stable = STABLE.includes(symbol);
  const { data: price } = useQuery({
    queryKey: ['ai-key-coin-price', symbol],
    enabled: !stable,
    staleTime: 60_000,
    refetchInterval: 60_000,
    queryFn: async () => (await fetchTokenPricesBySymbol([symbol]))[symbol] ?? null,
  });
  if (stable) return amountUsd.toFixed(2);
  const perCoin = price ? parseUnits(price.toFixed(PRICE_DECIMALS), PRICE_DECIMALS) : 0n;
  if (perCoin <= 0n) return null;
  const decimals = DECIMALS[symbol] ?? 6;
  const usd = withRoom(amountUsd) * 10n ** BigInt(PRICE_DECIMALS - 4 + decimals);
  // Up, never down: rounded down, it could fall under the network's minimum.
  return formatUnits((usd + perCoin - 1n) / perCoin, decimals);
};

/** A coin, then the network it is sent on. */
export const PickCoin = ({
  coins,
  loading,
  coin,
  network,
  amountUsd,
  offer,
  busy,
  problem,
  onCoin,
  onNetwork,
  onShow,
  onRetry,
  onBack,
}: {
  coins: AiCryptoCoin[] | undefined;
  loading: boolean;
  coin: AiCryptoCoin | undefined;
  network: AiCryptoNetwork | undefined;
  amountUsd: number;
  /** The first top-up bonus, while this account can have it. */
  offer: AiFirstTopUpBonus | null;
  busy: boolean;
  problem: string | null;
  onCoin: (symbol: string) => void;
  onNetwork: (chain: string) => void;
  onShow: () => void;
  onRetry: () => void;
  onBack: () => void;
}) => {
  let body;
  if (loading) {
    body = (
      <View className="h-[240px] items-center justify-center">
        <ActivityIndicator color={AI_API_BRAND} />
      </View>
    );
  } else if (!coins?.length) {
    body = (
      <>
        <Text className="text-[15px] leading-[21px] text-white/65">
          Paying with crypto isn’t available right now. Try again, or pay another way.
        </Text>
        <Submit secondary label="Try again" busy={false} disabled={false} onPress={onRetry} />
      </>
    );
  } else {
    body = (
      <>
        <View className="gap-2">
          <Label>Coin</Label>
          <View accessibilityRole="radiogroup" className="flex-row gap-2">
            {coins.map(({ symbol }) => {
              const checked = symbol === coin?.symbol;
              const icon = COIN_ICONS[symbol];
              return (
                <Pressable
                  key={symbol}
                  accessibilityRole="radio"
                  accessibilityLabel={symbol}
                  accessibilityState={{ checked }}
                  aria-checked={checked}
                  onPress={() => onCoin(symbol)}
                  className="flex-1 items-center gap-1.5 rounded-2xl bg-[#2B2B2B] pb-2.5 pt-3 active:opacity-80 web:transition-colors web:hover:bg-[#313131]"
                  style={{ borderWidth: 1.5, borderColor: checked ? AI_API_BRAND : 'transparent' }}
                >
                  {icon ? <SheetImage source={icon} width={28} /> : null}
                  <Text className="text-[13px] font-semibold text-white">{symbol}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <View className="gap-2">
          <Label>Network</Label>
          <View accessibilityRole="radiogroup" className="gap-2">
            {(coin?.networks ?? []).map(({ chain, name, minimumUsd }) => {
              const icon = NETWORK_ICONS[chain];
              const small = amountUsd < minimumUsd;
              return (
                <OptionRow
                  key={chain}
                  icon={icon ? <SheetImage source={icon} width={32} /> : null}
                  title={name}
                  subtitle={`From ${wholeUsd(minimumUsd)}${
                    chain === 'ETHEREUM' ? ', higher network fees' : ''
                  }`}
                  checked={chain === network?.chain}
                  disabled={small}
                  onPress={() => onNetwork(chain)}
                />
              );
            })}
          </View>
        </View>
        {offer ? (
          <View className="gap-2">
            <InfoRow label="Top-up amount" value={formatAiApiUsd(amountUsd)} />
            <BonusLine>
              {`Get ${formatAiApiAmount(offer.bonusUsd)} extra when your first deposit clears at ${formatAiApiAmount(offer.minimumUsd)} or more.`}
            </BonusLine>
          </View>
        ) : null}
        <Problem>{problem}</Problem>
        <Submit label="Show address" busy={busy} disabled={!network} onPress={onShow} />
      </>
    );
  }
  return (
    <>
      <StepTitle title="Pay with crypto" onBack={onBack} />
      {body}
    </>
  );
};

/** Where to send it, and how much. */
export const SendCrypto = ({
  target,
  amountUsd,
  offer,
  onWallet,
  onBack,
}: {
  target: AiCryptoAddress;
  amountUsd: number;
  offer: AiFirstTopUpBonus | null;
  /** Pay from a wallet connected to the page, where one can. */
  onWallet: (() => void) | null;
  onBack: () => void;
}) => {
  const { address, symbol, networkName, minimumUsd, chain } = target;
  const amount = useCoinAmount(symbol, amountUsd);
  const stable = STABLE.includes(symbol);
  const bonusUsd = firstTopUpBonusOn(offer, amountUsd);
  return (
    <>
      <StepTitle title={`Send ${symbol} on ${networkName}`} onBack={onBack} />
      <View className="gap-4">
        <View
          accessible
          accessibilityLabel={`QR code of the address: ${address}`}
          className="self-center rounded-[20px] bg-white p-4"
        >
          <QRCode value={address} size={172} color="#0F120F" backgroundColor="#FFFFFF" />
        </View>
        <CopyField label="Address" value={eclipseAddress(address)} copy={address} />
        <CopyField
          label={
            stable
              ? 'Amount'
              : `Amount, about ${formatAiApiUsd(Number(formatUnits(withRoom(amountUsd), 4)))}`
          }
          value={amount ? `${amount} ${symbol}` : `${formatAiApiUsd(amountUsd)} in ${symbol}`}
          copy={amount ?? undefined}
        />
        {bonusUsd ? (
          <BonusLine>
            {`The ${formatAiApiAmount(bonusUsd)} bonus is added separately after confirmation. Send only the amount shown.`}
          </BonusLine>
        ) : null}
        <Text className="text-[14px] leading-5 text-[#FFC75C]">
          Send only {symbol} on {networkName}, at least {wholeUsd(minimumUsd)}. Anything else may be
          lost.
        </Text>
        {onWallet ? (
          <Submit
            secondary
            label="Pay from a connected wallet"
            busy={false}
            disabled={false}
            onPress={onWallet}
          />
        ) : null}
        <Waiting>{`Waiting for your payment. It takes ${paymentTime(chain)}.`}</Waiting>
      </View>
    </>
  );
};

/** A payment made from this page, before the network has shown it to us. */
export interface SentPayment {
  amount: string;
  symbol: string;
  networkName: string;
}

/** A payment on its way into the balance. */
export const PaymentProgress = ({
  sent,
  deposit,
  offer,
  chain,
  email,
  onClose,
}: {
  sent: SentPayment | null;
  deposit: AiCryptoDeposit | null;
  offer: AiFirstTopUpBonus | null;
  chain: string;
  email: string | null;
  onClose: () => void;
}) => {
  const amount = deposit?.amount ?? sent?.amount;
  const symbol = deposit?.symbol ?? sent?.symbol ?? 'Crypto';
  const networkName = deposit?.networkName ?? sent?.networkName;
  const what = [amount, symbol].filter(Boolean).join(' ');
  const added = deposit?.state === 'added';

  if (deposit?.state === 'returned') {
    return (
      <>
        <StepTitle title="Payment sent back">
          {`We couldn’t add your ${what}, so it’s going back to where it came from. Nothing was added to your balance.`}
        </StepTitle>
        <Submit secondary label="Close" busy={false} disabled={false} onPress={onClose} />
      </>
    );
  }
  let bonusUsd = 0;
  if (deposit) bonusUsd = firstTopUpBonusOnDeposit(offer, deposit);
  else if (sent && STABLE.includes(sent.symbol)) {
    bonusUsd = firstTopUpBonusOn(offer, Number(sent.amount));
  }
  // What the balance goes up by in all, once the network fee is known.
  const totalUsd = deposit?.addedUsd == null ? null : deposit.addedUsd + bonusUsd;
  const addedUsd = totalUsd === null ? null : formatAiApiUsd(totalUsd);
  let title = deposit ? 'Payment found' : 'Payment sent';
  let body = `We’re adding ${addedUsd ?? 'it'} to your balance.`;
  if (bonusUsd && addedUsd) body = `${addedUsd} will be added after confirmation.`;
  if (added) {
    title = addedUsd ? `${addedUsd} added` : 'Payment added';
    body = 'Your key is on. Use it in chat and in your apps.';
  }
  let confirming = `Confirming on the network, ${paymentTime(chain)}`;
  if (added) confirming = 'Confirmed on the network';
  else if (deposit?.state === 'delayed') {
    confirming = 'Still confirming. It’s taking longer than usual, and your payment is safe.';
  }
  return (
    <>
      <StepTitle title={title}>{body}</StepTitle>
      <InfoCard>
        <ProgressRow state="done">
          {`${what} ${deposit ? 'received' : 'sent'}${networkName ? ` on ${networkName}` : ''}`}
        </ProgressRow>
        <ProgressRow state={added ? 'done' : 'now'}>{confirming}</ProgressRow>
        <ProgressRow state={added ? 'done' : 'next'}>Added to your balance</ProgressRow>
      </InfoCard>
      {bonusUsd ? (
        <BonusCard
          bonusUsd={bonusUsd}
          totalLabel={added ? 'Total API credit' : 'API credit after payment'}
          totalUsd={totalUsd}
        />
      ) : null}
      {added ? null : (
        <Text className="text-[14px] leading-5 text-white/65">
          {`You can close this window. ${
            email ? `We’ll email ${email} when it’s done.` : 'Your balance updates by itself.'
          }`}
        </Text>
      )}
      <Submit
        secondary={!added}
        label={added ? 'Done' : 'Close'}
        busy={false}
        disabled={false}
        onPress={onClose}
      />
    </>
  );
};
