import { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';

import { GiftSendTile } from '@/components/Gifts/GiftPromo';
import { QR_PAY_RAILS, RailFlag } from '@/components/Send/QrPay/QrPayRail';
import { Text } from '@/components/ui/text';
import { SEND_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCashoutEntry } from '@/hooks/useCashout';
import { useHasFeature } from '@/hooks/useFeatureAccess';
import { useQrPayEntry } from '@/hooks/useQrPay';
import { useTransfiCountryAvailability } from '@/hooks/useTransfiCountryAvailability';
import { track } from '@/lib/analytics';
import { getAsset } from '@/lib/assets';
import { QR_PAY_RAILS_LINE } from '@/lib/transfiErrors';
import { useCashoutStore } from '@/store/useCashoutStore';
import { useQrPayStore } from '@/store/useQrPayStore';
import { useSendStore } from '@/store/useSendStore';

const ICONS = {
  usdc: getAsset('images/send/usdc.svg'),
  usdt: getAsset('images/send/usdt.svg'),
  eth: getAsset('images/send/eth.svg'),
  ng: getAsset('images/send/ng.svg'),
  br: getAsset('images/send/br.svg'),
  eu: getAsset('images/send/eu.svg'),
  us: getAsset('images/send/us.svg'),
};

const SHOW_ADDITIONAL_METHODS = false;

/** The four rails' flags, overlapping like the other tiles' icons. */
function RailFlagStack() {
  return (
    <View className="flex-row items-center">
      {QR_PAY_RAILS.map(({ currency }, index) => (
        <View
          key={currency}
          className="overflow-hidden rounded-full border-[2.5px] border-card"
          style={{ marginLeft: index ? -8 : 0 }}
        >
          <RailFlag currency={currency} size={25} />
        </View>
      ))}
    </View>
  );
}

function IconStack({ icons }: { icons: (keyof typeof ICONS)[] }) {
  return (
    <View className="flex-row items-center">
      {icons.map((icon, index) => (
        <View
          key={icon}
          className={
            ['ng', 'br', 'eu', 'us'].includes(icon)
              ? 'overflow-hidden rounded-full border-[2.5px] border-card'
              : undefined
          }
          style={{ width: 30, height: 30, marginLeft: index ? -8 : 0 }}
        >
          <Image
            source={ICONS[icon]}
            contentFit="contain"
            style={
              icon === 'usdt'
                ? { width: 33, height: 33, left: -1.5, top: -1.5 }
                : ['ng', 'br', 'eu', 'us'].includes(icon)
                  ? { width: 30, height: 30, position: 'absolute', left: -2.5, top: -2.5 }
                  : { width: 30, height: 30 }
            }
          />
        </View>
      ))}
    </View>
  );
}

interface MethodTileProps {
  title: string;
  description: string;
  badge?: string;
  icons: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  hint?: string;
  loading?: boolean;
}

function MethodTile({
  title,
  description,
  badge,
  icons,
  onPress,
  disabled,
  hint,
  loading,
}: MethodTileProps) {
  const { width } = useWindowDimensions();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, description, badge].filter(Boolean).join('. ')}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      className="min-h-[138px] min-w-0 flex-1 justify-between gap-4 rounded-[20px] bg-card pb-[14px] pl-4 pr-[14px] pt-4 active:opacity-80 web:transition-colors web:enabled:hover:bg-card-hover"
    >
      <View className="gap-[3px]">
        <Text className="text-[17px] font-semibold leading-[21px] text-white">{title}</Text>
        <Text className="text-[13px] leading-[18px] text-white/55">{description}</Text>
      </View>
      <View className="flex-row flex-wrap items-center justify-between gap-y-2">
        {icons}
        {(badge || loading) && (
          <View className="rounded-full bg-[#333333] px-2 py-[3px]">
            {loading ? (
              <ActivityIndicator size="small" color="#FFD151" />
            ) : (
              <Text
                className="font-medium text-white/85"
                style={{ fontSize: width < 400 ? 11 : 13, lineHeight: 16 }}
              >
                {badge}
              </Text>
            )}
          </View>
        )}
      </View>
    </Pressable>
  );
}

export function SendMethodTiles() {
  const setModal = useSendStore(state => state.setModal);
  // Cash-out is whitelist-only (the backend refuses everyone else's orders), so
  // the tile is left out for other users rather than shown greyed out.
  const hasCashout = useHasFeature('cashout');
  const { isAvailable, isResolving } = useTransfiCountryAvailability();
  const { startCashout, isChecking } = useCashoutEntry();
  const resetCashout = useCashoutStore(state => state.reset);
  // Scan to Pay needs the camera, so it is a phone feature; whitelist-only
  // while TransFi's QR payouts are new.
  const hasQrPay = useHasFeature('qrPay') && Platform.OS !== 'web';
  const { startQrPay, isChecking: isCheckingQrPay } = useQrPayEntry();
  const resetQrPay = useQrPayStore(state => state.reset);

  return (
    <View className="gap-4">
      <Text className="px-0.5 pt-1 text-[16px] font-medium text-white/70">Choose how to send</Text>
      <View className="flex-row items-stretch gap-3">
        <MethodTile
          title="Crypto"
          description="USDC, USDT, ETH and more..."
          badge="~2 min"
          icons={<IconStack icons={['usdc', 'usdt', 'eth']} />}
          onPress={() => setModal(SEND_MODAL.OPEN_SEND_SEARCH)}
        />
        {hasCashout && (
          <MethodTile
            title="Local payout"
            description="Bank or mobile money in your currency"
            icons={<IconStack icons={['ng', 'br']} />}
            disabled={!isAvailable}
            hint={!isAvailable ? 'Local payouts are not available in your country.' : undefined}
            loading={isChecking || isResolving}
            onPress={() => {
              track(TRACKING_EVENTS.CASH_OUT_STARTED);
              resetCashout();
              void startCashout();
            }}
          />
        )}
      </View>
      {hasQrPay && (
        <View className="flex-row items-stretch">
          <MethodTile
            title="Scan to pay"
            description={`Pay shops with a ${QR_PAY_RAILS_LINE} code`}
            badge="New"
            icons={<RailFlagStack />}
            disabled={!isAvailable}
            hint={!isAvailable ? 'Scan to Pay is not available in your country.' : undefined}
            loading={isCheckingQrPay || isResolving}
            onPress={() => {
              resetQrPay();
              void startQrPay('tile');
            }}
          />
        </View>
      )}
      <GiftSendTile onOpen={() => setModal(SEND_MODAL.CLOSE)} />
      {SHOW_ADDITIONAL_METHODS && (
        <View className="flex-row items-stretch gap-3">
          <MethodTile
            title="Bank transfer"
            description="EUR by SEPA · USD by ACH"
            badge="1–3 days"
            icons={<IconStack icons={['eu', 'us']} />}
            onPress={() => setModal(SEND_MODAL.OPEN_BANK_TRANSFER)}
          />
          <MethodTile
            title="Pay anyone"
            description="@tag, or a link for anyone"
            badge="Coming soon"
            disabled
            icons={
              <View className="flex-row items-center">
                <View className="h-[30px] w-[30px] items-center justify-center rounded-full border-2 border-background bg-card">
                  <Image
                    source={getAsset('images/send/solid.svg')}
                    style={{ width: 15.7265, height: 18, opacity: 0.85 }}
                  />
                </View>
                <View className="-ml-2 h-[30px] w-[30px] items-center justify-center rounded-full border-2 border-card bg-popover">
                  <Image
                    source={getAsset('images/send/link.svg')}
                    style={{ width: 15, height: 15 }}
                  />
                </View>
              </View>
            }
          />
        </View>
      )}
    </View>
  );
}
