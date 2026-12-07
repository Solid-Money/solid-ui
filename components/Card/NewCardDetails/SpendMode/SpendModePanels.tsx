import { LayoutChangeEvent, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { Image } from 'expo-image';

import HelpBadge from '@/components/Card/NewCardDetails/SpendMode/HelpBadge';
import StockTickerIcon from '@/components/StockTickerIcon';
import { Text } from '@/components/ui/text';
import { getAsset } from '@/lib/assets';
import { isStockAssetIcon, stockOfIcon } from '@/lib/utils/stockAssetIcon';

import type {
  CollateralRowFigures,
  CreditModeFigures,
} from '@/components/Card/NewCardDetails/SpendMode/useCreditModeFigures';
import type {
  SpendableAssetIcon,
  SpendableAssetRow,
} from '@/components/Card/NewCardDetails/SpendMode/useSpendableAssetRows';
import type { SpendModeFigures } from '@/components/Card/NewCardDetails/SpendMode/useSpendModeFigures';
import type { ReactNode } from 'react';

/**
 * The cards the spend-mode surfaces are built from.
 *
 * Presentation only: every figure arrives as a prop from `useSpendModeFigures`, so the
 * same block shows the same number wherever it is placed.
 */

/**
 * Figma 29120:9486, which grows a row per spendable asset held: 23 above the header, the 50pt
 * header, 16 below the last row; the divider (27) and the "Spends in this order" title (34) when
 * there is a row to title or an "Edit order" to offer. A row is 48pt, or 56 with a second line.
 * Fixed per row, so the sheet can reserve room for the panel before it renders.
 *
 * With Base's stables and crypto beside Fuse's, a Safe can hold a dozen of these, and a panel
 * that grew a row each pushed the sheet off the screen. The list stops growing at four and a half
 * rows and scrolls inside the panel instead; the half row showing is what says there is more.
 */
const BALANCE_HEADER_HEIGHT = 23 + 50;
const BALANCE_ASSETS_TITLE_HEIGHT = 27 + 34;
const BALANCE_PANEL_BOTTOM = 16;
const MAX_ASSET_LIST_HEIGHT = 4.5 * 56;
const assetRowHeight = (row: Pick<SpendableAssetRow, 'subtitle' | 'detail'>) =>
  row.subtitle || row.detail ? 56 : 48;
const assetListContentHeight = (rows: readonly Pick<SpendableAssetRow, 'subtitle' | 'detail'>[]) =>
  rows.reduce((sum, row) => sum + assetRowHeight(row), 0);
const assetListHeight = (rows: readonly Pick<SpendableAssetRow, 'subtitle' | 'detail'>[]) =>
  Math.min(assetListContentHeight(rows), MAX_ASSET_LIST_HEIGHT);
/**
 * Whether the balance panel draws its "Spends in this order" title: over its rows, or with none
 * listed while "Edit order" is offered — every balance left out of the order still has to be
 * reachable from here to bring one back.
 */
export const balancePanelHasTitle = (rowCount: number, canEditOrder: boolean) =>
  rowCount > 0 || canEditOrder;
export const balancePanelHeight = (
  rows: readonly Pick<SpendableAssetRow, 'subtitle' | 'detail'>[],
  hasTitle = rows.length > 0,
) =>
  BALANCE_HEADER_HEIGHT +
  (hasTitle ? BALANCE_ASSETS_TITLE_HEIGHT : 0) +
  (rows.length ? assetListHeight(rows) : 0) +
  BALANCE_PANEL_BOTTOM;
/** Figma 25961:3504. Fixed, so the sheet can reserve room for any stack of these. */
export const BORROWED_PANEL_HEIGHT = 126;

/** Figma 31143:15608. The summary, its divider and the Credit details link. */
const CREDIT_BORROWED_HEIGHT = 119;
const CREDIT_DETAILS_LINK_HEIGHT = 48;
export const CREDIT_PANEL_HEIGHT = CREDIT_BORROWED_HEIGHT + 1 + CREDIT_DETAILS_LINK_HEIGHT;
/**
 * Figma 26974:14829, at its two-line wrap on the 419pt artboard. Not fixed like the panels:
 * a narrower sheet wraps the message to a third line, so the sheet measures the real one.
 */
export const SPEND_MODE_NOTICE_HEIGHT = 63;

const NOTICE_BACKGROUND = getAsset('images/spend-mode-credit-notice-bg.png');
const NOTICE_BADGE = getAsset('images/spend-mode-credit-notice-badge.svg');
const COLLATERAL_ICON = {
  usd: {
    source: getAsset('images/spend-mode-collateral-usd.svg'),
    width: 9.51181,
    height: 18.7791,
  },
  eur: {
    source: getAsset('images/spend-mode-collateral-eur.svg'),
    width: 17,
    height: 17,
  },
  // Figma 30396:14661: Bitcoin is a glyph in the tinted circle, like the yield shares.
  cbbtc: {
    source: getAsset('images/spend-mode-collateral-btc.svg'),
    width: 18,
    height: 18,
  },
} as const;

const CREDIT_DETAILS_CHEVRON = require('@/assets/images/credit-safety/next.svg');

/**
 * The crypto Base takes as collateral, drawn with the marks the deposit screen uses. WETH takes
 * the ETH mark, as `getTokenIcon` draws it on the repay step.
 */
const COLLATERAL_TOKEN_LOGO = {
  cbbtc: getAsset('images/cbbtc.png'),
  weth: getAsset('images/eth.png'),
  sol: getAsset('images/sol.png'),
  aave: getAsset('images/aave.png'),
  zec: getAsset('images/zec.png'),
} as const;

const TOKEN_LOGO = {
  usdc: getAsset('images/spend-mode-token-usdc.svg'),
  usdt: getAsset('images/spend-mode-token-usdt.svg'),
  eurc: getAsset('images/eurc.png'),
} as const;
const YIELD_GLYPH = {
  usd: {
    source: getAsset('images/spend-mode-yield-usd.svg'),
    width: 9.50464,
    height: 18.7649,
  },
  eur: COLLATERAL_ICON.eur,
} as const;
const BADGE_DOT = getAsset('images/spend-mode-badge-dot.svg');
/**
 * soETH's mark: the ETH Yield icon the portfolio draws, which is the ETH glyph already in the
 * same 10% white circle the soUSD and soEUR glyphs sit in here. Figma has no spend-mode glyph for
 * it, so the whole icon is drawn at the circle's size rather than a glyph inside one.
 */
const ETH_YIELD_ICON = getAsset('images/portfolio/eth.svg');

/** WBTC, by the mark `getTokenIcon` gives it. */
const BTC_TOKEN_LOGO = {
  wbtc: getAsset('images/wbtc.png'),
} as const;

/**
 * BTC Yield (soBTC): the mark Earn draws (`YieldIcon`), the Bitcoin glyph in the same tinted circle
 * as the soUSD and soEUR glyphs, at Earn's proportion (28 in a 40 circle).
 */
const BTC_YIELD_GLYPH = {
  source: getAsset('images/spend-mode-collateral-btc.svg'),
  width: 22,
  height: 22,
} as const;

/** The card mark the "How you earn" sheet gives card credit, drawn at the rows' 32pt. */
const CARD_CREDIT_LOGO = getAsset('images/referral-v4/card-40.svg');

/** A stock (its company logo) or its Stock Yield share (its ticker), at the rows' 32pt. */
const StockLogo = ({ icon }: { icon: string }) => {
  const stock = stockOfIcon(icon);
  if (!stock) return null;
  return (
    <View accessible={false} style={styles.tokenLogo}>
      <StockTickerIcon size={32} ticker={stock.ticker} logo={stock.isStock} />
    </View>
  );
};

/**
 * A spendable asset's 32pt logo. The stablecoins use their token logos (USDT's is drawn 36.7pt
 * with its ring overhanging, as in Figma); a yield share is the yield icon with the dot badge
 * (Figma "so-token / soUSD / badge dot").
 */
export const AssetLogo = ({ icon }: { icon: SpendableAssetIcon }) => {
  if (isStockAssetIcon(icon)) return <StockLogo icon={icon} />;
  if (icon === 'cardCredit') {
    return <Image accessible={false} source={CARD_CREDIT_LOGO} style={styles.tokenLogo} />;
  }
  if (icon === 'cbbtc' || icon === 'weth' || icon === 'sol' || icon === 'aave' || icon === 'zec') {
    return (
      <Image
        accessible={false}
        source={COLLATERAL_TOKEN_LOGO[icon]}
        style={styles.collateralLogo}
      />
    );
  }
  if (icon === 'wbtc') {
    return <Image accessible={false} source={BTC_TOKEN_LOGO.wbtc} style={styles.collateralLogo} />;
  }
  if (icon === 'sobtc') {
    return (
      <View accessible={false} style={styles.tokenLogo}>
        <View style={styles.yieldIcon}>
          <Image
            source={BTC_YIELD_GLYPH.source}
            style={{ width: BTC_YIELD_GLYPH.width, height: BTC_YIELD_GLYPH.height }}
          />
        </View>
        <Image source={BADGE_DOT} style={styles.badgeDot} />
      </View>
    );
  }
  if (icon === 'usdc' || icon === 'eurc') {
    return (
      <Image
        accessible={false}
        source={TOKEN_LOGO[icon]}
        style={icon === 'eurc' ? styles.eurcLogo : styles.tokenLogo}
      />
    );
  }
  if (icon === 'usdt') {
    return (
      <View accessible={false} style={styles.tokenLogo}>
        <Image source={TOKEN_LOGO.usdt} style={styles.usdtLogo} />
      </View>
    );
  }

  if (icon === 'soeth') {
    return (
      <View accessible={false} style={styles.tokenLogo}>
        <Image source={ETH_YIELD_ICON} style={styles.ethYieldIcon} />
        <Image source={BADGE_DOT} style={styles.badgeDot} />
      </View>
    );
  }

  const glyph = icon === 'sousd' ? YIELD_GLYPH.usd : YIELD_GLYPH.eur;
  return (
    <View accessible={false} style={styles.tokenLogo}>
      <View style={styles.yieldIcon}>
        <Image source={glyph.source} style={{ width: glyph.width, height: glyph.height }} />
      </View>
      <Image source={BADGE_DOT} style={styles.badgeDot} />
    </View>
  );
};

/**
 * A collateral row's mark: the yield glyphs and Bitcoin's in their tinted circle, or a token's own
 * logo for the crypto Figma has not drawn a glyph for. BTC Yield takes Earn's mark; WBTC the
 * coin `getTokenIcon` gives it, round at 32 like the other token logos.
 */
export const CollateralLogo = ({ icon }: { icon: CollateralRowFigures['icon'] }) => {
  if (isStockAssetIcon(icon)) return <StockLogo icon={icon} />;
  if (icon === 'sobtc') {
    return (
      <View accessible={false} style={styles.collateralIcon}>
        <Image
          source={BTC_YIELD_GLYPH.source}
          style={{ width: BTC_YIELD_GLYPH.width, height: BTC_YIELD_GLYPH.height }}
        />
      </View>
    );
  }
  if (icon === 'wbtc') {
    return <Image accessible={false} source={BTC_TOKEN_LOGO.wbtc} style={styles.collateralLogo} />;
  }
  if (icon === 'eth') {
    return <Image accessible={false} source={ETH_YIELD_ICON} style={styles.collateralEthIcon} />;
  }
  // The Base stablecoins: their token logos, drawn as the Cash panel draws them.
  if (icon === 'usdc' || icon === 'eurc') {
    return <Image accessible={false} source={TOKEN_LOGO[icon]} style={styles.collateralLogo} />;
  }
  if (icon === 'usdt') {
    return (
      <View accessible={false} style={styles.tokenLogo}>
        <Image source={TOKEN_LOGO.usdt} style={styles.usdtLogo} />
      </View>
    );
  }
  if (icon === 'usd' || icon === 'eur' || icon === 'cbbtc') {
    return (
      <View accessible={false} style={styles.collateralIcon}>
        <Image
          source={COLLATERAL_ICON[icon].source}
          style={{ width: COLLATERAL_ICON[icon].width, height: COLLATERAL_ICON[icon].height }}
        />
      </View>
    );
  }
  return (
    <Image accessible={false} source={COLLATERAL_TOKEN_LOGO[icon]} style={styles.collateralLogo} />
  );
};

/**
 * A panel's rows at a fixed height, scrolling once they outgrow it.
 *
 * Gesture handler's scroll view rather than React Native's, so on native a drag inside the list
 * scrolls the list instead of dragging the bottom sheet it sits in.
 */
const PanelList = ({
  height,
  overflows,
  children,
}: {
  height: number;
  overflows: boolean;
  children: ReactNode;
}) => (
  <ScrollView
    style={{ height }}
    scrollEnabled={overflows}
    nestedScrollEnabled
    showsVerticalScrollIndicator={false}
  >
    {children}
  </ScrollView>
);

interface BalancePanelProps {
  /** "$246.50": every spendable asset, euro ones at their dollar value. */
  balance: string;
  /** The assets behind it, one row each; the list is left out when the Safe holds none. */
  rows: readonly SpendableAssetRow[];
  /**
   * Opens the add-funds flow. Without one the pill is not drawn: it used to render with
   * nothing behind it, and a button that ignores the tap reads as broken.
   */
  onAddFunds?: () => void;
  /** The "?" beside "Spends in this order". */
  onHelpPress?: () => void;
  /** "Edit order": opens the Spend order screen. Without one the pill is not drawn. */
  onEditOrder?: () => void;
}

/**
 * "Your balance" with the Add funds pill, over the assets it is made of (Figma 29120:9486): USDC,
 * USDT and soUSD on Fuse, and what the Base module spends (soUSD, soETH, soEUR, EURC, the stables
 * and the crypto) once Base spending is enabled, each with its own value.
 * A euro asset reads in euros with its dollar value under it.
 */
export const SpendModeBalancePanel = ({
  balance,
  rows,
  onAddFunds,
  onHelpPress,
  onEditOrder,
}: BalancePanelProps) => {
  const hasTitle = balancePanelHasTitle(rows.length, !!onEditOrder);
  return (
    <View
      style={[styles.panel, styles.balancePanel, { height: balancePanelHeight(rows, hasTitle) }]}
    >
      <View style={styles.balanceHeader}>
        <View style={styles.balanceText}>
          <Text className="text-[16px] font-normal leading-[16px] text-white/70">Your balance</Text>
          <Text className="text-[24px] font-medium leading-[24px] text-white">{balance}</Text>
        </View>
        {onAddFunds ? (
          <Pressable
            accessibilityLabel="Add funds"
            accessibilityRole="button"
            className="transition-all active:scale-95 active:opacity-80"
            onPress={onAddFunds}
            style={styles.addFunds}
          >
            <Text className="text-[16px] font-semibold text-black">Add funds</Text>
          </Pressable>
        ) : null}
      </View>
      {hasTitle ? (
        <>
          <View style={styles.balanceDivider}>
            <View style={styles.balanceDividerLine} />
          </View>
          <View style={styles.assetsTitle}>
            <Text className="text-[18px] font-medium leading-[18px] text-white">
              {onEditOrder ? 'Spends in this order' : 'Spendable assets'}
            </Text>
            {onHelpPress ? (
              <Pressable
                accessibilityLabel={
                  onEditOrder ? 'How spend order works' : 'How spendable assets work'
                }
                accessibilityRole="button"
                className="active:opacity-80"
                hitSlop={12}
                onPress={onHelpPress}
              >
                <HelpBadge />
              </Pressable>
            ) : (
              <HelpBadge />
            )}
            {onEditOrder ? (
              <Pressable
                accessibilityLabel="Edit spend order"
                accessibilityRole="button"
                className="transition-all active:scale-95 active:opacity-80"
                hitSlop={8}
                onPress={onEditOrder}
                style={styles.editOrder}
              >
                <Text className="text-[14px] font-semibold text-white">Edit order</Text>
              </Pressable>
            ) : null}
          </View>
          {rows.length ? (
            <PanelList
              height={assetListHeight(rows)}
              overflows={assetListContentHeight(rows) > MAX_ASSET_LIST_HEIGHT}
            >
              {rows.map(row => (
                <View key={row.key} style={[styles.assetRow, { height: assetRowHeight(row) }]}>
                  <AssetLogo icon={row.icon} />
                  <View style={styles.assetLeft}>
                    <Text className="text-[16px] font-medium leading-[20px] text-white">
                      {row.name}
                    </Text>
                    {row.subtitle ? (
                      <Text className="text-[14px] font-normal leading-[18px] text-white/50">
                        {row.subtitle}
                      </Text>
                    ) : null}
                  </View>
                  <View style={styles.assetRight}>
                    <Text className="text-right text-[16px] font-medium leading-[20px] text-white">
                      {row.value}
                    </Text>
                    {row.detail ? (
                      <Text className="text-right text-[14px] font-normal leading-[18px] text-white/50">
                        {row.detail}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </PanelList>
          ) : null}
        </>
      ) : null}
    </View>
  );
};

/**
 * "Borrowed / $0.80 / $246.5 … at 5.57% APY" over the drawn-down track — the
 * block three surfaces share: the spend-mode sheet's Credit and Smart panels,
 * the borrow-position card on the card screen, and that card's own sheet.
 *
 * It draws no box of its own. Each of those three sits it on a different
 * background at a different inset, and the only thing that moves between them is
 * where the block starts, so the container owns the padding and this owns the
 * 35 / 15 rhythm inside it.
 */
export type BorrowedSummaryFigures = Pick<
  SpendModeFigures,
  'borrowed' | 'creditLimit' | 'borrowApy' | 'borrowedProgress'
>;

export const BorrowedSummary = ({
  borrowed,
  creditLimit,
  borrowApy,
  borrowedProgress,
  trackStyle,
}: BorrowedSummaryFigures & { trackStyle?: ViewStyle }) => (
  <>
    <Text className="px-5 text-[18px] font-medium leading-[18px] text-white">Borrowed</Text>
    <View style={styles.borrowedRow}>
      <Text className="text-[16px] font-normal leading-[16px] text-white/70">
        {borrowed} / {creditLimit}
      </Text>
      <Text className="text-[16px] font-normal leading-[16px] text-white/70">
        at {borrowApy} APY
      </Text>
    </View>
    <View style={[styles.track, trackStyle]}>
      {/* Clamped upstream, so this can only ever be 0–100%. */}
      <View style={[styles.fill, { width: `${borrowedProgress * 100}%` }]} />
    </View>
  </>
);

interface NoticeProps {
  message: string;
  /** Reports the rendered height, which grows when the message wraps further. */
  onLayout?: (event: LayoutChangeEvent) => void;
}

/**
 * "! Currently credit mode works only with your USD yield balance" — a caveat about the
 * highlighted mode, in yellow on a faint yellow wash (Figma 26974:14829).
 */
export const SpendModeNotice = ({ message, onLayout }: NoticeProps) => (
  <View onLayout={onLayout} style={styles.notice}>
    <Image
      accessible={false}
      source={NOTICE_BACKGROUND}
      contentFit="cover"
      style={StyleSheet.absoluteFill}
    />
    <View accessible={false} style={styles.noticeBadge}>
      <Image source={NOTICE_BADGE} style={StyleSheet.absoluteFill} />
      <Text className="text-[16px] font-extrabold leading-[18px] text-[#FFD151]">!</Text>
    </View>
    <Text className="flex-1 text-[16px] font-normal leading-[18px] text-[#FFD151]">{message}</Text>
  </View>
);

/** The borrowed block as the spend-mode sheet shows it (Figma 25961:3504). */
export const SpendModeBorrowedPanel = (figures: BorrowedSummaryFigures) => (
  <View style={[styles.panel, styles.borrowedPanel]}>
    <BorrowedSummary {...figures} />
  </View>
);

interface CreditPanelProps extends BorrowedSummaryFigures {
  /** The closest any loan is to liquidation, for the chip beside "Borrowed". */
  risk: CreditModeFigures['risk'];
  /** Whether anything is borrowed: with nothing, there is no health to report. */
  hasDebt: boolean;
  /** Opens the full Credit page. */
  onViewDetails: () => void;
}

/**
 * The chip beside "Borrowed" (Figma 30396:14678): green "Healthy", amber "Getting close", red
 * "At risk" for loans with a balance.
 */
const RISK_CHIP = {
  none: { label: 'Healthy', text: 'text-[#94F27F]', background: 'rgba(148, 242, 127, 0.15)' },
  // Amber, not red: red is kept for "At risk", where part of the loan can actually be sold.
  caution: {
    label: 'Getting close',
    text: 'text-[#F5B547]',
    background: 'rgba(245, 181, 71, 0.15)',
  },
  'at-risk': { label: 'At risk', text: 'text-[#D96167]', background: 'rgba(217, 97, 103, 0.15)' },
} as const;

/** Figma 31143:15608. The borrowed summary and a link to the full Credit page. */
export const SpendModeCreditPanel = ({
  risk,
  hasDebt,
  onViewDetails,
  ...borrowed
}: CreditPanelProps) => (
  <Pressable
    accessibilityLabel={[
      `Borrowed ${borrowed.borrowed} of ${borrowed.creditLimit} at ${borrowed.borrowApy} APY`,
      hasDebt ? RISK_CHIP[risk].label : null,
      'View Credit details',
    ]
      .filter(Boolean)
      .join('. ')}
    accessibilityRole="button"
    className="active:opacity-80"
    onPress={onViewDetails}
    style={[styles.panel, styles.creditPanel]}
  >
    <View style={styles.creditBorrowed}>
      <BorrowedSummary {...borrowed} trackStyle={styles.creditTrack} />
      {hasDebt ? (
        <View style={[styles.riskChip, { backgroundColor: RISK_CHIP[risk].background }]}>
          <Text className={`text-[14px] font-medium ${RISK_CHIP[risk].text}`}>
            {RISK_CHIP[risk].label}
          </Text>
        </View>
      ) : null}
    </View>
    <View style={styles.divider} />
    <View style={styles.detailsLink}>
      <Text className="text-[14px] text-white/50">View Credit details</Text>
      <Image accessible={false} source={CREDIT_DETAILS_CHEVRON} style={styles.detailsChevron} />
    </View>
  </Pressable>
);

const styles = StyleSheet.create({
  panel: { backgroundColor: '#2B2B2B', borderRadius: 20, overflow: 'hidden' },

  // Figma 29120:9486: 23 above, 23 / 24 at the sides; rows below a full-bleed divider.
  balancePanel: { paddingLeft: 23, paddingRight: 24, paddingTop: 23 },
  balanceHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 50,
    justifyContent: 'space-between',
  },
  balanceText: { flex: 1, gap: 10 },
  // 27 tall with the line 20 down, running edge to edge past the panel's padding.
  balanceDivider: { height: 27 },
  balanceDividerLine: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    height: 1,
    left: -23,
    position: 'absolute',
    right: -24,
    top: 20,
  },
  assetsTitle: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    height: 34,
    paddingBottom: 8,
    paddingTop: 6,
  },
  // Figma 30973:15374: the pill sits on the title row's right edge, 1 down from its top —
  // taller than the row's padded content, so placed rather than laid out.
  editOrder: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 100,
    paddingHorizontal: 12,
    paddingVertical: 6,
    position: 'absolute',
    right: 0,
    top: 1,
  },
  assetRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  assetLeft: { flex: 1, gap: 2 },
  assetRight: { alignItems: 'flex-end', gap: 2 },
  tokenLogo: { height: 32, width: 32 },
  eurcLogo: { borderRadius: 16, height: 32, width: 32 },
  // 36.7pt in a 32pt slot: its ring overhangs by 2.35 on every side (inset -7.35%).
  usdtLogo: { height: 36.7059, left: -2.35, position: 'absolute', top: -2.35, width: 36.7059 },
  // Figma "Yield icon": 31.976 × 31.373, 0.31 down, the glyph centred.
  yieldIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 31.373,
    height: 31.373,
    justifyContent: 'center',
    marginTop: 0.31,
    width: 31.976,
  },
  badgeDot: { height: 14, left: 20, position: 'absolute', top: 20, width: 14 },
  // The ETH Yield icon carries its own circle, at the yield icon's size and offset.
  ethYieldIcon: { height: 31.373, marginTop: 0.31, width: 31.976 },
  addFunds: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 100,
    height: 35,
    justifyContent: 'center',
    paddingHorizontal: 13,
  },

  // 126pt tall: the title at 23, the figures 35 below it, the track 15 below those.
  borrowedPanel: { height: BORROWED_PANEL_HEIGHT, paddingTop: 23 },
  borrowedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 17,
    paddingLeft: 20,
    paddingRight: 25,
  },
  // A 10pt round-capped stroke in Figma, so a 10pt bar with a 5pt radius here.
  track: {
    backgroundColor: '#464646',
    borderRadius: 5,
    height: 10,
    marginHorizontal: 23,
    marginTop: 15,
    overflow: 'hidden',
  },
  fill: { backgroundColor: '#94F27F', borderRadius: 5, height: 10 },

  creditPanel: { height: CREDIT_PANEL_HEIGHT },
  creditBorrowed: { height: CREDIT_BORROWED_HEIGHT, paddingTop: 23 },
  creditTrack: { marginLeft: 18, marginRight: 20 },
  // Figma 30396:14678: 19 down, its right edge on the figures' 365 of 385.
  riskChip: {
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 4,
    position: 'absolute',
    right: 20,
    top: 19,
  },
  detailsLink: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    height: CREDIT_DETAILS_LINK_HEIGHT,
    justifyContent: 'center',
  },
  detailsChevron: { height: 16, width: 16 },
  divider: { backgroundColor: 'rgba(255, 255, 255, 0.08)', height: 1 },
  // 32 × 31.4 in Figma, the glyph centred in it at its own size.
  collateralIcon: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 15.698,
    height: 31.396,
    justifyContent: 'center',
    width: 32,
  },
  collateralLogo: { borderRadius: 16, height: 32, width: 32 },
  // soETH: the ETH Yield icon carries its own circle, at the collateral circle's size.
  collateralEthIcon: { height: 31.396, width: 32 },

  // Figma places the badge at 15, the message at 50.5 and 12 from the top, and leaves 15
  // under it and 17.5 after it — all from the outer edge. Padding here starts inside the
  // 1pt border, so each is one less; the badge then centres on the message block.
  notice: {
    alignItems: 'center',
    borderColor: 'rgba(255, 209, 81, 0.15)',
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 13.5,
    overflow: 'hidden',
    paddingBottom: 14,
    paddingLeft: 14,
    paddingRight: 16.5,
    paddingTop: 11,
  },
  noticeBadge: { alignItems: 'center', height: 22, justifyContent: 'center', width: 22 },
});
