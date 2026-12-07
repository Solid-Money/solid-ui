import { StyleSheet, View } from 'react-native';
import { Bitcoin, DollarSign, Euro } from 'lucide-react-native';

import FuseLogoSkeleton from '@/assets/images/fuse-logo-skeleton';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import type { CashbackAssetKey } from '@/lib/types/cashback-asset';

/** The ticker in the circle where an asset has no glyph (Eli's "ANTH" for Anthropic). */
const TICKERS: Partial<Record<CashbackAssetKey, string>> = {
  ANT: 'ANTH',
  SPCX: 'SPCX',
  AAPL: 'AAPL',
  NVDA: 'NVDA',
};

/**
 * An asset's mark in a glass circle (T-506, Eli's asset icons): the FUSE
 * logo, $, €, ₿, or the stock's ticker. Built from the app's own FUSE logo and
 * lucide glyphs, so nothing is exported from Figma.
 */
export default function CashbackAssetIcon({
  asset,
  size = 40,
  dimmed = false,
  bare = false,
  className,
}: {
  asset: CashbackAssetKey | string;
  size?: number;
  dimmed?: boolean;
  /** The mark alone, for a row that draws its own circle (Settings). */
  bare?: boolean;
  className?: string;
}) {
  const color = dimmed ? 'rgba(255,255,255,0.4)' : '#FFFFFF';
  const glyph = Math.round(size * 0.5);
  const key = asset as CashbackAssetKey;
  let mark: React.ReactNode;
  if (key === 'FUSE') {
    // The skeleton logo, filled: Eli's solid FUSE mark, sharp at any size.
    mark = (
      <FuseLogoSkeleton
        width={glyph * 0.9}
        height={glyph}
        viewBox="0 0 17 19"
        fill={color}
        opacity={dimmed ? 0.4 : 1}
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
        className={cn('font-semibold', dimmed ? 'text-white/40' : 'text-white')}
        style={[styles.ticker, { fontSize: Math.max(8, Math.round(size * 0.24)) }]}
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
        backgroundColor: bare ? 'transparent' : 'rgba(255,255,255,0.1)',
      }}
      accessible={false}
    >
      {mark}
    </View>
  );
}

const styles = StyleSheet.create({
  ticker: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal', letterSpacing: 0.3 },
});
