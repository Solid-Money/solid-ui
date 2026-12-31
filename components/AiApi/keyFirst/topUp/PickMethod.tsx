import { View } from 'react-native';

import { aiApiKeepsMinimum, formatAiApiLimit } from '@/components/AiApi/aiApiFormat';
import { formatAiApiAmount } from '@/components/AiApi/aiApiPage';
import { Amounts, Problem, Submit } from '@/components/AiApi/AiKeySheets';
import {
  BonusCard,
  firstTopUpBonusOffer,
  firstTopUpBonusOn,
} from '@/components/AiApi/keyFirst/FirstTopUpBonus';
import { Text } from '@/components/ui/text';

import { formatUsdc, usdcOf } from './PayFromSolid';
import { Label, OptionRow, PayTile, SheetImage, StepTitle } from './TopUpParts';

import type { AiFirstTopUpBonus } from '@/lib/api/ai-key';

export type TopUpMethod = 'card' | 'crypto' | 'solid' | 'cash-app';

/** The two most sent coins, one over the other. */
const CryptoTile = () => (
  <View className="h-10 w-10">
    <View className="absolute left-0 top-0">
      <SheetImage source="images/ai-api/pay/usdc-tile.svg" width={27} />
    </View>
    <View className="absolute bottom-0 right-0">
      <SheetImage source="images/ai-api/pay/eth-tile.svg" width={27} />
    </View>
  </View>
);

const CONTINUE: Record<Exclude<TopUpMethod, 'card'>, string> = {
  crypto: 'Continue with crypto',
  solid: 'Continue with Solid balance',
  'cash-app': 'Continue with Cash App',
};

/** An amount, and how to pay it. */
const PickMethod = ({
  methods,
  method,
  optionsUsd,
  amountUsd,
  offer,
  minimumUsd,
  email,
  solid,
  busy,
  problem,
  onAmount,
  onMethod,
  onContinue,
}: {
  methods: TopUpMethod[];
  method: TopUpMethod;
  optionsUsd: number[];
  amountUsd: number;
  /** The first top-up bonus, while this account can have it. */
  offer: AiFirstTopUpBonus | null;
  minimumUsd: number;
  email: string | null;
  solid: { signedIn: boolean; balance: bigint | undefined };
  /** Leaving for Stripe, with what is picked now. */
  busy: boolean;
  problem: string | null;
  onAmount: (amountUsd: number) => void;
  onMethod: (method: TopUpMethod) => void;
  onContinue: () => void;
}) => {
  const { signedIn, balance } = solid;
  const bonusUsd = firstTopUpBonusOn(offer, amountUsd);
  const short = signedIn && balance !== undefined && balance < usdcOf(amountUsd);
  let solidLine = 'Log in to use it';
  if (signedIn) {
    solidLine =
      balance === undefined
        ? 'USDC on Base'
        : `${formatUsdc(balance)} available${short ? ', not enough' : ''}`;
  }
  const row = (id: TopUpMethod) => ({
    checked: method === id,
    disabled: busy,
    onPress: () => onMethod(id),
  });
  return (
    <>
      <StepTitle title="Top up">
        {offer
          ? firstTopUpBonusOffer(offer)
          : 'One balance for chat and your API key. You only pay for what you use.'}
      </StepTitle>
      <Amounts
        large
        label="Amount"
        options={optionsUsd}
        value={amountUsd}
        disabled={busy}
        onPick={onAmount}
      />
      {bonusUsd ? (
        <BonusCard
          bonusUsd={bonusUsd}
          totalLabel="Total API credit"
          totalUsd={amountUsd + bonusUsd}
        />
      ) : null}
      <View className="gap-2">
        <Label>Pay with</Label>
        <View accessibilityRole="radiogroup" className="gap-2">
          {methods.includes('card') ? (
            <OptionRow
              {...row('card')}
              icon={
                <PayTile>
                  <SheetImage source="images/ai-api/pay/credit-card.svg" width={20} />
                </PayTile>
              }
              title="Card, Apple Pay or Google Pay"
              subtitle="Checkout by Stripe"
            />
          ) : null}
          {methods.includes('crypto') ? (
            <OptionRow
              {...row('crypto')}
              icon={<CryptoTile />}
              title="Crypto"
              subtitle="USDC, USDT, ETH or BTC"
            />
          ) : null}
          {methods.includes('solid') ? (
            <OptionRow
              {...row('solid')}
              icon={
                <PayTile color="#000000">
                  <SheetImage
                    source="images/ai-api/pay/solid-mark.svg"
                    width={15.7759}
                    height={18}
                  />
                </PayTile>
              }
              title="Solid balance"
              subtitle={solidLine}
              disabled={busy || short}
            />
          ) : null}
          {methods.includes('cash-app') ? (
            <OptionRow
              {...row('cash-app')}
              icon={
                <PayTile color="#00D633">
                  <Text className="text-[20px] font-bold text-[#0F120F]">$</Text>
                </PayTile>
              }
              title="Cash App"
              subtitle="US only"
            />
          ) : null}
        </View>
      </View>
      {aiApiKeepsMinimum(minimumUsd) ? (
        <Text className="text-[14px] leading-5 text-white/65">
          Keep at least {formatAiApiAmount(minimumUsd)} in your balance. Requests stop below that.
        </Text>
      ) : null}
      <Problem>{problem}</Problem>
      <View className="gap-3">
        <Submit
          label={
            method === 'card'
              ? `Continue to Stripe · ${formatAiApiLimit(amountUsd)}`
              : CONTINUE[method]
          }
          busy={busy}
          disabled={method === 'solid' && short}
          onPress={onContinue}
        />
        {email ? (
          <Text className="text-center text-[13px] leading-[18px] text-white/50">
            Added to the balance of {email}
          </Text>
        ) : null}
      </View>
    </>
  );
};

export default PickMethod;
