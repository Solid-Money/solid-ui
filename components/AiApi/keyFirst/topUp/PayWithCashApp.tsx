import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { formatAiApiLimit } from '@/components/AiApi/aiApiFormat';
import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import { Problem, Submit, useAction } from '@/components/AiApi/AiKeySheets';
import { startAiKeyDeposit } from '@/components/AiApi/keyFirst/useAiKeyDeposits';
import { Text } from '@/components/ui/text';
import { useDimension } from '@/hooks/useDimension';
import { payAiKeyWithCashApp } from '@/lib/api/ai-key';

import { CopyField, StepTitle, Waiting } from './TopUpParts';

/** Whether an invoice can no longer be paid. */
const useIsPast = (at: string | null | undefined) => {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const left = at ? Date.parse(at) - Date.now() : NaN;
    setPast(left <= 0);
    if (!(left > 0) || left > 2 ** 31 - 1) return;
    const timer = setTimeout(() => setPast(true), left);
    return () => clearTimeout(timer);
  }, [at]);
  return past;
};

/** Cash App, in the US: a code to scan from a computer, or its app on a phone. */
const PayWithCashApp = ({
  secret,
  amountUsd,
  countryCode,
  onStarted,
  onBack,
}: {
  secret: string;
  amountUsd: number;
  countryCode: string;
  /** The payment can be made from here on; `before` are the ones there already. */
  onStarted: (before: string[]) => void;
  onBack: () => void;
}) => {
  const { isDesktop } = useDimension();
  // On a phone without the app, or whose browser won't open it.
  const [unopened, setUnopened] = useState(false);
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  const start = useAction(async () => {
    const [invoice, before] = await Promise.all([
      payAiKeyWithCashApp(secret, { amountUsd, countryCode }),
      startAiKeyDeposit(secret),
    ]);
    // Not over what was gone on to: another way to pay has its own address.
    if (isHere.current) onStarted(before);
    return invoice;
  });
  const { mutate, data } = start;
  useEffect(() => mutate(undefined), [mutate]);
  const expired = useIsPast(data?.expiresAt);

  let body;
  if (start.message || expired) {
    body = (
      <>
        <Problem>{start.message ?? 'This payment request has expired.'}</Problem>
        <Submit
          label="Try again"
          busy={start.isPending}
          disabled={false}
          onPress={() => mutate(undefined)}
        />
      </>
    );
  } else if (!data) {
    body = (
      <View className="h-[240px] items-center justify-center">
        <ActivityIndicator color={AI_API_BRAND} />
      </View>
    );
  } else {
    const { cashAppUrl, invoice } = data;
    // A phone's camera opens Cash App from its link, but not from a bare invoice.
    const scan = isDesktop || !cashAppUrl;
    body = (
      <View className="gap-4">
        {scan ? (
          <View
            accessible
            accessibilityLabel="QR code to pay with Cash App"
            className="self-center rounded-[20px] bg-white p-4"
          >
            <QRCode
              value={cashAppUrl ?? invoice}
              size={172}
              color="#0F120F"
              backgroundColor="#FFFFFF"
            />
          </View>
        ) : null}
        <CopyField label="Amount" value={formatAiApiLimit(amountUsd)} />
        {cashAppUrl && !isDesktop ? (
          <Submit
            label="Open Cash App"
            busy={false}
            disabled={false}
            onPress={() => {
              setUnopened(false);
              void Linking.openURL(cashAppUrl).catch(() => setUnopened(true));
            }}
          />
        ) : null}
        {cashAppUrl && !isDesktop && unopened ? (
          <>
            <Problem>We couldn’t open Cash App. Copy the link and open it yourself.</Problem>
            <CopyField label="Payment link" value="cash.app" copy={cashAppUrl} />
          </>
        ) : null}
        <Waiting>Waiting for your payment. It takes about 3 minutes.</Waiting>
      </View>
    );
  }
  return (
    <>
      <StepTitle title="Pay with Cash App" onBack={onBack}>
        {data && !expired
          ? isDesktop
            ? 'Scan the code with your phone’s camera, then confirm in Cash App.'
            : 'Open Cash App and confirm the payment, then come back here.'
          : null}
      </StepTitle>
      {body}
      {data && !expired ? (
        <Text className="text-center text-[13px] leading-[18px] text-white/50">
          Only in the US. A small network fee comes out of the amount.
        </Text>
      ) : null}
    </>
  );
};

export default PayWithCashApp;
