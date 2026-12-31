import { View } from 'react-native';
import { Gift } from 'lucide-react-native';
import { parseUnits } from 'viem';

import { formatAiApiUsd } from '@/components/AiApi/aiApiFormat';
import { formatAiApiAmount } from '@/components/AiApi/aiApiPage';
import { Text } from '@/components/ui/text';

import type { AiCryptoDeposit, AiFirstTopUpBonus } from '@/lib/api/ai-key';

/** The brand's green, inline: see LIMIT_LABEL in AiApiPrimitives.tsx. */
const GREEN = '#94F27F';
/** Worth a dollar each: what was sent counts, whatever the network took of it. */
const DOLLAR_COINS = ['USDC', 'USDT'];
/** As fine as any network keeps them, so no amount is rounded up to the minimum. */
const COIN_DECIMALS = 18;

type Offer = AiFirstTopUpBonus | null | undefined;

/** What a top-up of `amountUsd` would earn: 0 when nothing is offered, or it is too small. */
export const firstTopUpBonusOn = (offer: Offer, amountUsd: number): number =>
  offer && amountUsd >= offer.minimumUsd ? offer.bonusUsd : 0;

/** The same for coins sent, compared as they are. 0 for a coin with a price of its own. */
export const firstTopUpBonusOnSent = (
  offer: Offer,
  { symbol, amount }: { symbol: string | null; amount: string | null },
): number => {
  if (!offer || !DOLLAR_COINS.includes(symbol ?? '') || !/^\d+(\.\d+)?$/.test(amount ?? '')) {
    return 0;
  }
  const minimum = parseUnits(offer.minimumUsd.toFixed(2), COIN_DECIMALS);
  return parseUnits(amount ?? '0', COIN_DECIMALS) >= minimum ? offer.bonusUsd : 0;
};

/** What a payment to the account's address earned, or will once it is added. */
export const firstTopUpBonusOnDeposit = (
  offer: Offer,
  {
    state,
    symbol,
    amount,
    addedUsd,
    bonusUsd,
  }: Pick<AiCryptoDeposit, 'state' | 'symbol' | 'amount' | 'addedUsd' | 'bonusUsd'>,
): number => {
  // Said by the backend: by then the offer is gone, as it was taken up.
  if (state === 'added') return bonusUsd ?? 0;
  if (state === 'returned') return 0;
  return (
    firstTopUpBonusOnSent(offer, { symbol, amount }) || firstTopUpBonusOn(offer, addedUsd ?? 0)
  );
};

/** "Get $5 extra on your first top-up of $25 or more." */
export const firstTopUpBonusOffer = ({ bonusUsd, minimumUsd }: AiFirstTopUpBonus) =>
  `Get ${formatAiApiAmount(bonusUsd)} extra on your first top-up of ${formatAiApiAmount(minimumUsd)} or more.`;

/** A line about the bonus, in green. */
export const BonusLine = ({
  children,
  icon = false,
  centered = false,
}: {
  children: string;
  icon?: boolean;
  centered?: boolean;
}) => (
  <View className={centered ? 'flex-row items-center justify-center gap-2' : 'flex-row gap-2'}>
    {icon ? <Gift size={16} color={GREEN} /> : null}
    <Text className="shrink text-[14px] leading-5" style={{ color: GREEN }}>
      {children}
    </Text>
  </View>
);

/** The bonus, and what it makes the top-up come to. */
export const BonusCard = ({
  bonusUsd,
  totalLabel,
  totalUsd,
}: {
  bonusUsd: number;
  totalLabel: string;
  /** Null while it isn't known what the payment itself adds. */
  totalUsd: number | null;
}) => (
  <View
    className="gap-3 rounded-2xl bg-brand/10 px-4 py-3.5"
    style={{ borderWidth: 1, borderColor: 'rgba(148,242,127,0.35)' }}
  >
    <View className="flex-row items-center gap-2.5">
      <Gift size={18} color={GREEN} />
      <Text className="flex-1 text-[15px] font-semibold text-white">First top-up bonus</Text>
      <Text className="text-[15px] font-semibold" style={{ color: GREEN }}>
        +{formatAiApiUsd(bonusUsd)}
      </Text>
    </View>
    {totalUsd === null ? null : (
      <>
        <View className="h-px bg-white/10" />
        <View className="flex-row items-center justify-between gap-3">
          <Text className="text-[14px] text-white/65">{totalLabel}</Text>
          <Text className="text-[15px] font-semibold text-white">{formatAiApiUsd(totalUsd)}</Text>
        </View>
      </>
    )}
  </View>
);
