import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Href, router } from 'expo-router';
import {
  Check,
  CircleDollarSign,
  Clock,
  CreditCard,
  Globe,
  Layers,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react-native';
import { formatUnits } from 'viem';

import CardBottomSheet from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet';
import { sheetBodyInset } from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet.types';
import SheetIconButton from '@/components/Card/NewCardDetails/SpendMode/SheetIconButton';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';

import type { StocksTurnOnPhase } from '@/hooks/useStocksTurnOn';
import type { EscrowedToken, StocksBlocker, StocksStatus } from '@/lib/stocksTurnOn';

const BRAND = '#94F27F';
const MUTED = 'rgba(255,255,255,0.6)';
const SHEET_TOP = 28;
const SHEET_BOTTOM = 32;

type Step = 'intro' | 'risks';

export interface StocksTurnOnSheetProps {
  isOpen: boolean;
  onClose: () => void;
  status: StocksStatus | undefined;
  phase: StocksTurnOnPhase;
  blocker: StocksBlocker | null;
  error: string | null;
  /** The label on the success screen's button, e.g. "Buy Apple". */
  continueLabel: string;
  onCheck: () => Promise<boolean>;
  onTurnOn: () => void;
  /** Success: open what the user tapped. */
  onContinue: () => void;
  onRetry: () => void;
}

const formatUsd = (micro: bigint) =>
  `$${(Number(micro) / 1e6).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatEscrow = (escrow: EscrowedToken[]) =>
  escrow
    .filter(entry => entry.decimals !== undefined)
    .map(entry =>
      `${Number(formatUnits(entry.amount, entry.decimals as number)).toLocaleString('en-US', {
        maximumFractionDigits: 2,
      })} ${entry.symbol ?? ''}`.trim(),
    )
    .join(', ');

const PrimaryButton = ({
  label,
  onPress,
  disabled,
  isLoading,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  isLoading?: boolean;
}) => (
  <Button
    variant="brand"
    onPress={onPress}
    disabled={disabled || isLoading}
    accessibilityLabel={label}
    accessibilityState={{ disabled: disabled || isLoading }}
    className={`h-12 self-stretch rounded-full px-6 ${disabled ? 'bg-[#2A2A2A]' : ''}`}
  >
    {isLoading ? (
      <ActivityIndicator color="#000000" />
    ) : (
      <Text
        className="text-[16px] font-semibold leading-[22px]"
        style={{ color: disabled ? 'rgba(255,255,255,0.5)' : '#000000' }}
      >
        {label}
      </Text>
    )}
  </Button>
);

const SecondaryButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    className="h-11 items-center justify-center self-stretch web:hover:opacity-70"
  >
    <Text className="text-[16px] font-medium leading-5" style={{ color: 'rgba(255,255,255,0.65)' }}>
      {label}
    </Text>
  </Pressable>
);

const CheckRow = ({ children }: { children: ReactNode }) => (
  <View className="flex-row items-center gap-3">
    <Check size={18} color={BRAND} strokeWidth={2.6} />
    <Text className="flex-1 text-[15px] font-medium leading-5 text-white">{children}</Text>
  </View>
);

const RiskRow = ({
  icon,
  title,
  body,
  isLast,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  isLast?: boolean;
}) => (
  <View className={`flex-row gap-3 px-4 py-3.5 ${isLast ? '' : 'border-b border-[#2A2A2A]'}`}>
    <View className="size-9 items-center justify-center rounded-full bg-[#2A2A2A]">{icon}</View>
    <View className="flex-1 gap-[3px]">
      <Text className="text-[15px] font-semibold leading-5 text-white">{title}</Text>
      <Text className="text-[13px] leading-[18px]" style={{ color: MUTED }}>
        {body}
      </Text>
    </View>
  </View>
);

const Checkbox = ({
  checked,
  onToggle,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
}) => (
  <Pressable
    accessibilityRole="checkbox"
    accessibilityState={{ checked }}
    onPress={onToggle}
    className="flex-row items-start gap-3"
  >
    <View
      className="size-6 items-center justify-center rounded-[7px]"
      style={
        checked
          ? { backgroundColor: BRAND }
          : { borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)' }
      }
    >
      {checked && <Check size={15} color="#000000" strokeWidth={3} />}
    </View>
    <Text className="flex-1 text-[14px] leading-5" style={{ color: 'rgba(255,255,255,0.88)' }}>
      {children}
    </Text>
  </Pressable>
);

const Title = ({ children, center }: { children: ReactNode; center?: boolean }) => (
  <Text
    accessibilityRole="header"
    className={`text-[28px] font-semibold leading-[34px] text-white ${center ? 'text-center' : ''}`}
  >
    {children}
  </Text>
);

const Body = ({ children, center }: { children: ReactNode; center?: boolean }) => (
  <Text
    className={`text-[15px] leading-[21px] ${center ? 'text-center' : ''}`}
    style={{ color: MUTED }}
  >
    {children}
  </Text>
);

const StatusIcon = ({ tone, children }: { tone: 'brand' | 'warn'; children: ReactNode }) => (
  <View
    className="size-24 items-center justify-center rounded-full"
    style={{
      backgroundColor: tone === 'brand' ? 'rgba(148,242,127,0.14)' : 'rgba(255,190,92,0.14)',
    }}
  >
    {children}
  </View>
);

const Footnote = ({ children }: { children: ReactNode }) => (
  <Text className="text-center text-[12px] leading-4" style={{ color: 'rgba(255,255,255,0.5)' }}>
    {children}
  </Text>
);

/**
 * Turn on Stocks: the consent that moves a Base card onto the core that can hold stocks.
 * Canvas: https://claude.ai/artifact/UXBwKX6zoJzfsUbAzrxQWK
 *
 * One sheet, one screen at a time: the first-tap intro, the risks and consent, a Blocked
 * screen when credit or a pending payment holds the move up, then progress, success or
 * failure. The passkey prompt between consent and progress is the system's own.
 *
 * The copy never says contract, core or migration.
 */
const StocksTurnOnSheet = ({
  isOpen,
  onClose,
  status,
  phase,
  blocker,
  error,
  continueLabel,
  onCheck,
  onTurnOn,
  onContinue,
  onRetry,
}: StocksTurnOnSheetProps) => {
  const [step, setStep] = useState<Step>('intro');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [notRestricted, setNotRestricted] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStep('intro');
    setAgreedTerms(false);
    setNotRestricted(false);
  }, [isOpen]);

  // Mid-flight the sheet can't be dismissed: closing would hide a batch that is still landing.
  const isBusy = phase === 'signing' || phase === 'submitting';
  const isMove = status === 'needs-move';

  const handleContinue = async () => {
    if (await onCheck()) setStep('risks');
  };

  const goToCredit = () => {
    onClose();
    router.push(path.CARD_CREDIT as Href);
  };

  const renderIntro = () => (
    <View className="items-center gap-4">
      <View
        className="rounded-[6px] px-2 py-[3px]"
        style={{ backgroundColor: 'rgba(148,242,127,0.14)' }}
      >
        <Text className="text-[12px] font-medium" style={{ color: BRAND }}>
          New
        </Text>
      </View>
      <Title center>Turn on Stocks</Title>
      <Body center>
        Own stocks, or earn yield on them. Spend or borrow against both with your card.
      </Body>

      <View className="flex-row gap-2.5 self-stretch">
        <View className="flex-1 gap-1.5 rounded-[18px] bg-[#242424] p-3.5">
          <TrendingUp size={22} color="#FFFFFF" />
          <Text className="text-[15px] font-semibold text-white">Stocks</Text>
          <Text className="text-[13px] leading-[18px]" style={{ color: MUTED }}>
            Hold a stock token that follows the share price.
          </Text>
        </View>
        <View className="flex-1 gap-1.5 rounded-[18px] bg-[#242424] p-3.5">
          <CircleDollarSign size={22} color={BRAND} />
          <Text className="text-[15px] font-semibold text-white">Stock Yield</Text>
          <Text className="text-[13px] leading-[18px]" style={{ color: MUTED }}>
            Same stock, plus yield paid in the stock.
          </Text>
        </View>
      </View>

      {isMove && (
        <View className="gap-3.5 self-stretch rounded-[20px] bg-[#242424] p-4">
          <CheckRow>Same card, balance and spending limits</CheckRow>
          <CheckRow>Credit or Cash mode stays as it is</CheckRow>
          <CheckRow>One passkey tap, no fee</CheckRow>
        </View>
      )}

      {error && <Text className="text-center text-[13px] text-[#FF6B6B]">{error}</Text>}

      <View className="mt-1 gap-2 self-stretch">
        <PrimaryButton
          label="Continue"
          onPress={handleContinue}
          // Not held on the status read: Continue reads the chain fresh anyway.
          isLoading={phase === 'checking'}
        />
        <SecondaryButton label="Not now" onPress={onClose} />
      </View>
      <Footnote>
        {isMove
          ? 'This updates your card account so it can hold stocks. If you skip it, nothing changes.'
          : 'If you skip it, nothing changes.'}
      </Footnote>
    </View>
  );

  const renderRisks = () => {
    const ready = agreedTerms && notRestricted;
    return (
      <View className="gap-6">
        <View className="gap-1.5">
          <Title>Before you turn on Stocks</Title>
          <Body>Stocks carry more risk than your yield balances. Read this and confirm.</Body>
        </View>

        <View className="rounded-[20px] bg-[#242424]">
          <RiskRow
            icon={<Layers size={18} color="#FFFFFF" />}
            title="You own a stock token, not the share"
            body="Stocks and Stock Yield both hold a token that tracks the share price. No voting rights."
          />
          <RiskRow
            icon={<CircleDollarSign size={18} color="#FFFFFF" />}
            title="Stock Yield lends your stock out"
            body="To earn yield, the stock is lent to a partner. Yield is variable and not guaranteed. Leaving Stock Yield can take up to 3 days while the loan unwinds."
          />
          <RiskRow
            icon={<TrendingDown size={18} color="#FFFFFF" />}
            title="You can lose money"
            body="Stock prices move every day and can fall a lot, in both Stocks and Stock Yield."
          />
          <RiskRow
            icon={<CreditCard size={18} color="#FFFFFF" />}
            title="Card spending and borrowing"
            body="Stocks and Stock Yield can be spent or used as card collateral. If prices fall, some of them can be sold to repay what you borrowed."
          />
          <RiskRow
            icon={<Clock size={18} color="#FFFFFF" />}
            title="Weekends"
            body="Markets close at weekends, so we use Friday’s closing price until Monday."
          />
          <RiskRow
            icon={<Globe size={18} color="#FFFFFF" />}
            title="Not available everywhere"
            body="Stocks aren’t offered to residents of some countries."
            isLast
          />
        </View>

        <View className="gap-3.5">
          <Checkbox checked={agreedTerms} onToggle={() => setAgreedTerms(value => !value)}>
            I’ve read the risks above and agree to the Stocks Terms.
          </Checkbox>
          <Checkbox checked={notRestricted} onToggle={() => setNotRestricted(value => !value)}>
            I’m not a resident of a country where Stocks are restricted.
          </Checkbox>
        </View>

        <View className="gap-3">
          <PrimaryButton
            label="Agree and turn on"
            onPress={onTurnOn}
            disabled={!ready}
            isLoading={phase === 'signing'}
          />
          <Footnote>We save your agreement with the date and the version of these terms.</Footnote>
        </View>
      </View>
    );
  };

  const renderProgress = () => (
    <View className="items-center gap-4 py-6">
      <ActivityIndicator size="large" color={BRAND} />
      <Title center>Turning on Stocks</Title>
      <Body center>This takes about 30 seconds. You can leave this screen.</Body>
      <Footnote>Your balance and collateral stay in your account the whole time.</Footnote>
    </View>
  );

  const renderDone = () => (
    <View className="items-center gap-4">
      <StatusIcon tone="brand">
        <Check size={44} color={BRAND} strokeWidth={2.6} />
      </StatusIcon>
      <Title center>Stocks are on</Title>
      <Body center>
        Buy Stocks or Stock Yield, and spend or borrow against both with your card.
      </Body>
      {isMove && (
        <View className="gap-3 self-stretch">
          <Text className="text-[15px]" style={{ color: 'rgba(255,255,255,0.55)' }}>
            Nothing else changed
          </Text>
          <View className="rounded-[20px] bg-[#242424]">
            <View className="flex-row justify-between border-b border-[#2A2A2A] px-4 py-[15px]">
              <Text className="text-[15px]" style={{ color: MUTED }}>
                Card
              </Text>
              <Text className="text-[15px] font-medium text-white">Same card</Text>
            </View>
            <View className="flex-row justify-between border-b border-[#2A2A2A] px-4 py-[15px]">
              <Text className="text-[15px]" style={{ color: MUTED }}>
                Mode and limits
              </Text>
              <Text className="text-[15px] font-medium text-white">Unchanged</Text>
            </View>
            <View className="flex-row justify-between px-4 py-[15px]">
              <Text className="text-[15px]" style={{ color: MUTED }}>
                Stocks and Stock Yield
              </Text>
              <Text className="text-[15px] font-medium" style={{ color: BRAND }}>
                Spend and borrow
              </Text>
            </View>
          </View>
        </View>
      )}
      <View className="mt-2 gap-2 self-stretch">
        <PrimaryButton label={continueLabel} onPress={onContinue} />
        <SecondaryButton label="Back to Earn" onPress={onClose} />
      </View>
    </View>
  );

  const renderFailed = () => (
    <View className="items-center gap-4">
      <StatusIcon tone="warn">
        <TriangleAlert size={40} color="#FFBE5C" />
      </StatusIcon>
      <Title center>Stocks weren’t turned on</Title>
      <Body center>
        Nothing changed. Your card, balance and collateral are exactly as they were.
      </Body>
      <View className="mt-2 gap-2 self-stretch">
        <PrimaryButton label="Try again" onPress={onRetry} />
        <SecondaryButton label="Close" onPress={onClose} />
      </View>
    </View>
  );

  // The batch went to the network and its confirmation did not come back. It may still land, so
  // this never says nothing changed, and offers no retry that could send it again.
  const renderUnconfirmed = () => (
    <View className="items-center gap-4">
      <StatusIcon tone="warn">
        <Clock size={40} color="#FFBE5C" />
      </StatusIcon>
      <Title center>Still confirming</Title>
      <Body center>
        Your request was sent, but we couldn’t confirm it yet. It can take a few minutes. Your
        balance and collateral stay in your account.
      </Body>
      <View className="mt-2 gap-2 self-stretch">
        <PrimaryButton label="OK" onPress={onClose} />
      </View>
    </View>
  );

  const renderBlocked = (found: StocksBlocker) => {
    if (found.kind === 'credit') {
      const escrow = formatEscrow(found.escrow);
      return (
        <View className="gap-4">
          <Title>Repay your credit first</Title>
          <Body>
            Stocks need your card account updated, and that can only happen with nothing borrowed.
          </Body>
          <View className="rounded-[20px] bg-[#242424]">
            <View
              className={`flex-row justify-between px-4 py-[15px] ${escrow ? 'border-b border-[#2A2A2A]' : ''}`}
            >
              <Text className="text-[15px]" style={{ color: MUTED }}>
                Credit balance
              </Text>
              <Text className="text-[15px] font-medium text-white">{formatUsd(found.debtUsd)}</Text>
            </View>
            {!!escrow && (
              <View className="flex-row justify-between gap-4 px-4 py-[15px]">
                <Text className="text-[15px]" style={{ color: MUTED }}>
                  Collateral
                </Text>
                <Text className="flex-1 text-right text-[15px] font-medium text-white">
                  {escrow}
                </Text>
              </View>
            )}
          </View>
          <View className="mt-1 gap-2">
            <PrimaryButton label={`Repay ${formatUsd(found.debtUsd)}`} onPress={goToCredit} />
            <SecondaryButton label="Not now" onPress={onClose} />
          </View>
          <Footnote>
            You can borrow again after Stocks are on, with stocks as collateral too.
          </Footnote>
        </View>
      );
    }

    if (found.kind === 'pending') {
      return (
        <View className="gap-4">
          <Title>A card payment is still processing</Title>
          <Body>We can turn on Stocks once it settles. This usually takes a day or two.</Body>
          <View className="flex-row items-center gap-3 rounded-[20px] bg-[#242424] px-4 py-3.5">
            <View className="flex-1">
              <Text className="text-[15px] font-medium text-white" numberOfLines={1}>
                {found.payment.merchant}
              </Text>
              <Text className="text-[13px]" style={{ color: MUTED }}>
                Pending
              </Text>
            </View>
            <Text className="text-[15px] font-medium text-white">
              {found.payment.amount} {found.payment.currency}
            </Text>
          </View>
          <View className="mt-1 gap-2">
            <PrimaryButton label="OK" onPress={onClose} />
          </View>
        </View>
      );
    }

    return (
      <View className="gap-4">
        <Title>Your card is paused</Title>
        <Body>
          Stocks can’t be turned on while your card is paused. Contact support to unpause it.
        </Body>
        <View className="mt-1 gap-2">
          <PrimaryButton label="OK" onPress={onClose} />
        </View>
      </View>
    );
  };

  const renderBody = () => {
    if (phase === 'blocked' && blocker) return renderBlocked(blocker);
    if (phase === 'submitting') return renderProgress();
    if (phase === 'done') return renderDone();
    if (phase === 'failed') return renderFailed();
    if (phase === 'unconfirmed') return renderUnconfirmed();
    return step === 'risks' ? renderRisks() : renderIntro();
  };

  const showBack = step === 'risks' && (phase === 'idle' || phase === 'checking');

  return (
    <CardBottomSheet
      isOpen={isOpen}
      onOpenChange={open => {
        if (!open && !isBusy) onClose();
      }}
      contentKey="stocks-turn-on"
      designTop={SHEET_TOP}
      designBottom={SHEET_BOTTOM}
      scrollable
    >
      {({ topPadding, presentation }) => (
        <View style={{ paddingTop: topPadding, paddingHorizontal: sheetBodyInset(presentation) }}>
          {!isBusy && (
            <View className="mb-2 flex-row justify-between">
              {showBack ? (
                <SheetIconButton
                  icon="back"
                  accessibilityLabel="Back"
                  onPress={() => setStep('intro')}
                />
              ) : (
                <View />
              )}
              <SheetIconButton icon="close" accessibilityLabel="Close" onPress={onClose} />
            </View>
          )}
          {renderBody()}
        </View>
      )}
    </CardBottomSheet>
  );
};

export default StocksTurnOnSheet;
