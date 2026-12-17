import { View } from 'react-native';
import { Image } from 'expo-image';

import { Text } from '@/components/ui/text';
import { AssetPath, getAsset } from '@/lib/assets';
import { railFor } from '@/lib/qrPay';

/** The four rails, in the order the screens list them. */
export const QR_PAY_RAILS = [
  { currency: 'BRL', rail: 'PIX' },
  { currency: 'IDR', rail: 'QRIS' },
  { currency: 'VND', rail: 'VietQR' },
  { currency: 'PHP', rail: 'QR Ph' },
] as const;

const FLAGS: Partial<Record<string, AssetPath>> = {
  BRL: 'images/flag-brl.png',
  IDR: 'images/flag-idr.png',
  PHP: 'images/flag-php.png',
};

/**
 * A currency's flag, round. Vietnam has no flag asset yet, so its flag is
 * drawn: a red disc with the yellow star.
 */
export const RailFlag = ({ currency, size = 16 }: { currency: string; size?: number }) => {
  const asset = FLAGS[currency.toUpperCase()];
  if (asset) {
    return (
      <Image
        source={getAsset(asset)}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        contentFit="cover"
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View
      className="items-center justify-center bg-[#DA251D]"
      style={{ width: size, height: size, borderRadius: size / 2 }}
    >
      <Text style={{ color: '#FFFF00', fontSize: size * 0.6, lineHeight: size * 0.75 }}>★</Text>
    </View>
  );
};

/** "🇮🇩 QRIS": a rail's flag and name. */
export const RailLabel = ({
  currency,
  rail,
  className,
}: {
  currency: string;
  rail?: string;
  className?: string;
}) => (
  <View className="flex-row items-center gap-1.5">
    <RailFlag currency={currency} />
    <Text className={className ?? 'text-base font-semibold'}>{railFor(currency, rail)}</Text>
  </View>
);

/** The four rails as chips, under the scanner's frame. */
export const RailChips = () => (
  <View className="mt-4 flex-row flex-wrap justify-center gap-1.5">
    {QR_PAY_RAILS.map(({ currency, rail }) => (
      <View
        key={currency}
        className="flex-row items-center gap-1.5 rounded-full bg-black/50 px-2.5 py-1"
      >
        <RailFlag currency={currency} size={14} />
        <Text className="text-xs font-semibold text-white">{rail}</Text>
      </View>
    ))}
  </View>
);

/** The merchant at the top of Amount: initial, name, rail and country. */
export const MerchantCard = ({
  merchantName,
  currency,
  rail,
  country,
}: {
  merchantName?: string;
  currency: string;
  rail?: string;
  country?: string;
}) => {
  const name = merchantName?.trim() || 'Merchant';
  return (
    <View className="flex-row items-center gap-3 rounded-2xl bg-card p-4">
      <View className="h-10 w-10 items-center justify-center rounded-full bg-[#2C3A2A]">
        <Text className="text-base font-bold text-brand">{name.charAt(0).toUpperCase()}</Text>
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        <Text className="text-base font-semibold" numberOfLines={1}>
          {name}
        </Text>
        <View className="flex-row items-center gap-1.5">
          <RailFlag currency={currency} size={14} />
          <Text className="text-xs text-muted-foreground">
            {[railFor(currency, rail), country].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
    </View>
  );
};
