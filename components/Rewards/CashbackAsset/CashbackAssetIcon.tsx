import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Bitcoin, DollarSign, Euro } from 'lucide-react-native';

import FuseLogoSkeleton from '@/assets/images/fuse-logo-skeleton';
import { Text } from '@/components/ui/text';
import { stockLogo } from '@/constants/stockLogos';
import { cn } from '@/lib/utils';

import type { CashbackAssetKey } from '@/lib/types/cashback-asset';

/** The ticker in the circle where an asset has no glyph (Eli's "ANTH" for Anthropic). */
const TICKERS: Partial<Record<CashbackAssetKey, string>> = {
  ANT: 'ANTH',
  SPCX: 'SPCX',
  AAPL: 'AAPL',
  NVDA: 'NVDA',
};

const PICKER_MARKS: Partial<
  Record<CashbackAssetKey, { source: number; width: number; height: number }>
> = {
  BTC: { source: require('@/assets/images/cashback-picker/bitcoin.svg'), width: 56, height: 56 },
  EUR: {
    source: require('@/assets/images/cashback-picker/euro.svg'),
    width: 50.048,
    height: 50.048,
  },
  FUSE: {
    source: require('@/assets/images/cashback-picker/fuse-disc.svg'),
    width: 114.154,
    height: 112,
  },
  USD: {
    source: require('@/assets/images/cashback-picker/dollar.svg'),
    width: 27.8723,
    height: 55.0281,
  },
};

/**
 * An asset's mark in a glass circle, with optional company logos for stocks.
 */
export default function CashbackAssetIcon({
  asset,
  size = 40,
  dimmed = false,
  bare = false,
  picker = false,
  showStockLogo = picker,
  className,
}: {
  asset: CashbackAssetKey | string;
  size?: number;
  dimmed?: boolean;
  /** The mark alone, for a row that draws its own circle (Settings). */
  bare?: boolean;
  picker?: boolean;
  showStockLogo?: boolean;
  className?: string;
}) {
  const dimMark = dimmed && !picker;
  const color = dimMark ? 'rgba(255,255,255,0.4)' : '#FFFFFF';
  const glyph = Math.round(size * 0.5);
  const key = asset as CashbackAssetKey;
  const companyLogo = showStockLogo ? stockLogo(key) : undefined;
  const pickerMark = picker ? PICKER_MARKS[key] : undefined;
  let mark: React.ReactNode;
  if (companyLogo) {
    const logoSize = Math.round(size * (picker ? 0.68 : 0.9));
    mark = (
      <Image
        source={companyLogo}
        contentFit="contain"
        accessible={false}
        style={{
          width: logoSize,
          height: logoSize,
          borderRadius: logoSize / 2,
          opacity: dimMark ? 0.4 : 1,
        }}
      />
    );
  } else if (pickerMark) {
    mark = (
      <Image
        source={pickerMark.source}
        accessible={false}
        style={{
          width: pickerMark.width,
          height: pickerMark.height,
          transform: [{ scale: size / 112 }],
        }}
        contentFit="contain"
      />
    );
  } else if (key === 'FUSE') {
    // The skeleton logo, filled: Eli's solid FUSE mark, sharp at any size.
    mark = (
      <FuseLogoSkeleton
        width={glyph * 0.9}
        height={glyph}
        viewBox="0 0 17 19"
        fill={color}
        opacity={dimMark ? 0.4 : 1}
      />
    );
  } else if (key === 'USD') {
    mark = <DollarSign size={glyph} color={color} strokeWidth={1.75} />;
  } else if (key === 'EUR') {
    mark = <Euro size={glyph} color={color} strokeWidth={1.75} />;
  } else if (key === 'BTC') {
    mark = <Bitcoin size={glyph} color={color} strokeWidth={2.25} />;
  } else {
    const ticker = TICKERS[key] ?? String(asset).slice(0, 4);
    mark = (
      <Text
        className={cn('font-semibold', dimMark ? 'text-white/40' : 'text-white')}
        style={[
          styles.ticker,
          picker
            ? { fontSize: Math.round(size * 0.225), letterSpacing: size * 0.009 }
            : { fontSize: Math.max(8, Math.round(size * 0.24)) },
        ]}
        numberOfLines={1}
        allowFontScaling={false}
      >
        {ticker}
      </Text>
    );
  }
  return (
    <View
      className={cn(
        'items-center justify-center rounded-full',
        !bare && 'border border-white/10',
        className,
      )}
      style={{
        width: size,
        height: size,
        backgroundColor:
          bare || (picker && key === 'FUSE') ? 'transparent' : 'rgba(255,255,255,0.1)',
        opacity: picker && dimmed ? 0.4 : 1,
        ...(picker && styles.pickerEdge),
      }}
      accessible={false}
    >
      {mark}
    </View>
  );
}

const styles = StyleSheet.create({
  pickerEdge: {
    borderWidth: 1.5,
    borderTopColor: 'rgba(255,255,255,0.22)',
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  ticker: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal', letterSpacing: 0.3 },
});
