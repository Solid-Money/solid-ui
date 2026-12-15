import { type ReactNode, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused } from '@react-navigation/native';

import {
  CoreCardPerkIcon,
  CoreGlobePerkIcon,
  CoreRocketPerkIcon,
} from '@/assets/images/rewards-tiers/core-tier-icons';
import { Text } from '@/components/ui/text';
import { useReferralCountdown } from '@/hooks/useReferralCountdown';
import { type AssetPath, getAsset } from '@/lib/assets';
import {
  type BlackFridayOffer,
  formatBlackFridayFuse,
  promotionalCashback,
} from '@/lib/blackFriday';
import {
  cashbackBandForTier,
  cashbackBandsFootnote,
  formatBandRate,
  formatBandUsd,
} from '@/lib/cashbackBands';
import { type PurchaseLimitNotice, purchaseLimitSentence } from '@/lib/cashbackPurchaseLimit';
import { trackNeedsTopUp, trackProgress, trackStatusLine } from '@/lib/tierBalance';
import { formatTierCashbackRate } from '@/lib/tierCashback';
import { formatPriceUsd, offerLockInviteDiscount } from '@/lib/tierUpgrade';
import {
  type CashbackBandsTier,
  type RewardsCashbackBands,
  RewardsTier,
  type TierBalanceRouteDto,
  type TierBalanceTrackDto,
  type TierBenefits,
  type TierCardFx,
  type TierFees,
  type TierMembershipContracts,
  type TierOffer,
} from '@/lib/types';

import BlackFridayTierPanel, {
  BLACK_FRIDAY_GOLD,
  BlackFridayChip,
  BlackFridayTierPrice,
} from './BlackFridayTierOffer';
import {
  type CashbackCategoryKey,
  formatCashbackRate,
  hasCategoryArtwork,
  unlockTierForCategory,
} from './categoryCashback';
import SubscriptionBrandBadge from './SubscriptionBrandBadge';
import { SUBSCRIPTION_CATEGORIES, type SubscriptionBrand } from './subscriptionBrands';
import {
  type PerkIconName,
  TIER_LABELS,
  TIER_PRESENTATION,
  type TierOfferRow,
  tierOfferRows,
  type TierPerk,
  tierPresentationContent,
  tierPresentationFees,
} from './tierBenefitsPresentation';
import { CARD_FX_FOOTNOTE, cardFxPerk, withCardFxRow } from './tierCardFx';
import TierStar from './TierHero/TierStar';
import { PointsProgress } from './TierUpgradeCard';

const ART = {
  [RewardsTier.CORE]: { source: 'images/rewards-tiers/v4/card-core.png', width: 350, height: 254 },
  [RewardsTier.PRIME]: {
    source: 'images/rewards-tiers/v4/card-prime.png',
    width: 309,
    height: 213,
  },
  [RewardsTier.ULTRA]: {
    source: 'images/rewards-tiers/v4/card-ultra.png',
    width: 309,
    height: 213,
  },
} as const;
const STATS_GLASS = {
  [RewardsTier.CORE]: { source: 'images/rewards-tiers/v4/stats-core-glass.png', height: 93 },
  [RewardsTier.PRIME]: { source: 'images/rewards-tiers/v4/stats-prime-glass.png', height: 94 },
  [RewardsTier.ULTRA]: { source: 'images/rewards-tiers/v4/stats-ultra-glass.png', height: 95 },
} as const;
// Measured from the Figma stars' transforms relative to each card's PNG bounds.
// The existing transparent animations include padding around their visible shape.
const CARD_STARS = {
  [RewardsTier.CORE]: {
    x: 170.78,
    y: 124.87,
    size: (118.25 * 470) / 412,
    rotation: '-98.4225deg',
    opacity: 0.9,
    still: 'images/rewards-tiers/v4/card-core-still.png',
  },
  [RewardsTier.PRIME]: {
    // Compensate for the exported star's padding and the hero's Prime nudge.
    x: 148.8,
    y: 112.5,
    size: (114.554 * 0.951 * 470) / 394,
    rotation: '-8.4225deg',
    opacity: 1,
    still: 'images/rewards-tiers/v4/card-prime-still.png',
  },
  [RewardsTier.ULTRA]: {
    x: 147.98,
    y: 106.98,
    size: (113.029 * 470) / 388,
    rotation: '-8.4225deg',
    opacity: 1,
    still: 'images/rewards-tiers/v4/card-ultra-still.png',
  },
} as const;
const scaleFor = (width: number) => Math.min(width / 420, 1);
const medium = (s: number) => ({
  fontFamily: 'MonaSans_500Medium',
  fontSize: 16 * s,
  lineHeight: 18 * s,
  color: '#FFFFFF',
});
const regular = (s: number) => ({
  fontFamily: 'MonaSans_400Regular',
  fontSize: 14 * s,
  lineHeight: 16 * s,
  color: 'rgba(255,255,255,0.7)',
});
/** The accent green, and the fill behind it on the "New" tag and a fee this tier pays less of. */
const GREEN = '#94F27F';
const GREEN_FILL = 'rgba(148,242,127,0.16)';
/** The notes under the panels: 14px at a 1.1 line height. */
const footnote = (s: number) => [regular(s), { marginHorizontal: 17 * s, lineHeight: 15.4 * s }];

/** One overscanned backdrop, driven by the same UI-thread position as the pager. */
export function TierBenefitsBackground({
  position,
  width,
  topInset,
}: {
  position: SharedValue<number>;
  width: number;
  topInset: number;
}) {
  const s = scaleFor(width);
  const reduceMotion = useReducedMotion();
  const motion = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: reduceMotion
          ? 104 * s
          : Math.max(0, Math.min(2, -position.value / width)) * 104 * s,
      },
    ],
  }));
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: 0,
            left: (width - 420 * s) / 2 - 425 * s,
            width: 952 * s,
            height: 533 * s,
          },
          motion,
        ]}
      >
        <Image
          source={getAsset('images/rewards-tiers/v4/background.png')}
          contentFit="fill"
          transition={0}
          style={{ width: '100%', height: '100%', opacity: 0.4 }}
        />
      </Animated.View>
      <LinearGradient
        colors={['#0F0F1000', '#0F0F10']}
        style={{
          position: 'absolute',
          top: 430 * s,
          left: 0,
          right: 0,
          height: 160 * s + topInset,
        }}
      />
    </View>
  );
}

function TierCardArtwork({
  tier,
  s,
  active,
  position,
  width,
}: {
  tier: RewardsTier;
  s: number;
  active: boolean;
  position: SharedValue<number>;
  width: number;
}) {
  const reduceMotion = useReducedMotion();
  const [starReady, setStarReady] = useState(false);
  const [baseReady, setBaseReady] = useState(false);
  const [posterReady, setPosterReady] = useState(false);
  const focused = useIsFocused();
  const entrance = useSharedValue(reduceMotion ? 1 : 0);
  const artworkReady = posterReady || (baseReady && starReady);
  useEffect(() => {
    if (reduceMotion) {
      entrance.value = 1;
    } else if (!focused) {
      cancelAnimation(entrance);
      entrance.value = 0;
    } else if (artworkReady) {
      entrance.value = withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) });
    }
    return () => cancelAnimation(entrance);
  }, [artworkReady, entrance, focused, reduceMotion]);
  const index = [RewardsTier.CORE, RewardsTier.PRIME, RewardsTier.ULTRA].indexOf(tier);
  const cardMotion = useAnimatedStyle(() => {
    const distance = reduceMotion ? 0 : Math.max(-1, Math.min(1, -position.value / width - index));
    // A reversible, gentle exit/entrance that follows the finger and the pager's snap.
    const progress = Math.min(1, Math.abs(distance) / 0.9);
    const fade = progress * progress * (3 - 2 * progress);
    return {
      opacity: (1 - fade) * entrance.value,
      transform: [
        { translateY: (Math.abs(distance) * 8 + (1 - entrance.value) * 12) * s },
        { rotate: `${distance * 24 - (1 - entrance.value) * 10}deg` },
        { scale: (0.82 + entrance.value * 0.18) * (1 - fade * 0.18) },
      ],
    };
  });
  const art = ART[tier];
  const star = CARD_STARS[tier];
  const showStill = !starReady || !baseReady || reduceMotion;
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: (325 - art.height / 2) * s,
          left: (width - art.width * s) / 2,
          width: art.width * s,
          height: art.height * s,
        },
        cardMotion,
      ]}
    >
      <Image
        source={getAsset(art.source)}
        accessibilityLabel={`${TIER_LABELS[tier]} Visa card`}
        contentFit="contain"
        transition={0}
        onDisplay={() => setBaseReady(true)}
        style={{ width: art.width * s, height: art.height * s }}
      />
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          position: 'absolute',
          left: (star.x - star.size / 2) * s,
          top: (star.y - star.size / 2) * s,
          width: star.size * s,
          height: star.size * s,
          opacity: showStill ? 0 : star.opacity,
          transform: [{ rotate: star.rotation }],
        }}
      >
        <TierStar
          preload
          tier={tier}
          size={star.size * s}
          playing={active && focused && !reduceMotion}
          onReady={() => setStarReady(true)}
        />
      </View>
      {showStill && (
        <Image
          source={getAsset(star.still)}
          pointerEvents="none"
          accessible={false}
          contentFit="contain"
          transition={0}
          onDisplay={() => setPosterReady(true)}
          style={StyleSheet.absoluteFill}
        />
      )}
    </Animated.View>
  );
}

function Panel({
  title,
  s,
  accessory,
  children,
}: {
  title?: string;
  s: number;
  accessory?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        marginHorizontal: 17 * s,
        marginTop: 15 * s,
        borderRadius: 20 * s,
        overflow: 'hidden',
        backgroundColor: '#1C1C1C',
      }}
    >
      {title && (
        <>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: 19 * s,
            }}
          >
            <Text style={[medium(s), { color: 'rgba(255,255,255,0.7)' }]}>{title}</Text>
            {accessory}
          </View>
          <View style={styles.divider} />
        </>
      )}
      {children}
    </View>
  );
}

function ValuePill({
  value,
  s,
  locked = false,
  highlight = false,
  gold = false,
  struckValue,
}: {
  value: string;
  s: number;
  locked?: boolean;
  /** Green, for a fee this tier pays less of than Core. */
  highlight?: boolean;
  gold?: boolean;
  /** A regular price, drawn struck through before `value` while a sale runs. */
  struckValue?: string;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5 * s,
        paddingHorizontal: 14 * s,
        minHeight: 36 * s,
        borderRadius: 100,
        backgroundColor: locked
          ? 'rgba(255,255,255,0.06)'
          : highlight
            ? GREEN_FILL
            : 'rgba(255,255,255,0.1)',
      }}
    >
      {locked && (
        <Image
          source={getAsset('images/rewards-tiers/v4/lock.svg')}
          style={{ width: 12 * s, height: 12 * s }}
          contentFit="contain"
        />
      )}
      {struckValue ? (
        <Text
          accessibilityLabel={`Regular price ${struckValue}`}
          style={[
            medium(s),
            {
              fontSize: 14 * s,
              color: 'rgba(255,255,255,0.45)',
              textDecorationLine: 'line-through',
            },
          ]}
        >
          {struckValue}
        </Text>
      ) : null}
      <Text
        style={[
          medium(s),
          locked && { fontSize: 15 * s, color: 'rgba(255,255,255,0.45)' },
          highlight && { color: GREEN },
          gold && { color: BLACK_FRIDAY_GOLD },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function StatsBand({
  tier,
  s,
  benefits,
  band,
  campaignCashback,
}: {
  tier: RewardsTier;
  s: number;
  benefits?: TierBenefits;
  /** This tier's cashback band, for a user on bands: its rate is the cashback stat. */
  band?: CashbackBandsTier;
  campaignCashback?: number;
}) {
  const content = tierPresentationContent(tier, benefits, band);
  const web = Platform.OS === 'web';
  return (
    <View
      style={{
        width: 385 * s,
        alignSelf: 'center',
        height: STATS_GLASS[tier].height * s,
        borderRadius: 24 * s,
        overflow: 'hidden',
      }}
    >
      <Image
        source={getAsset(STATS_GLASS[tier].source)}
        contentFit="fill"
        transition={0}
        pointerEvents="none"
        accessible={false}
        style={StyleSheet.absoluteFill}
      />
      <View style={{ flexDirection: 'row', flex: 1 }}>
        {content.stats.map(stat => {
          const offerRate = stat.label === 'Cashback' ? campaignCashback : undefined;
          const value = offerRate ? `${offerRate}%` : stat.value;
          const color = offerRate ? BLACK_FRIDAY_GOLD : content.accent;
          const statTextClass =
            web && !offerRate ? `tier-benefits-stat tier-benefits-stat-${tier}` : undefined;
          const percent = value.endsWith('%');
          const dollar = value.startsWith('$');
          return (
            <View
              key={stat.label}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                gap: (web ? 3 : 6) * s,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', height: 46 * s }}>
                {dollar && (
                  <Text
                    className={statTextClass}
                    style={{
                      fontFamily: 'MonaSans_400Regular',
                      fontSize: 25 * s,
                      lineHeight: (web ? 25 : 32) * s,
                      ...(web && { marginTop: 5 * s, letterSpacing: -1 * s }),
                      color,
                    }}
                  >
                    $
                  </Text>
                )}
                <Text
                  className={web ? `font-light ${statTextClass ?? ''}` : undefined}
                  style={{
                    fontFamily: 'MonaSans_300Light',
                    fontSize: 46 * s,
                    lineHeight: 46 * s,
                    letterSpacing: -1.84 * s,
                    color,
                  }}
                >
                  {value.replace(/[%$]/g, '')}
                </Text>
                {percent && (
                  <Text
                    className={statTextClass}
                    style={{
                      fontFamily: 'MonaSans_400Regular',
                      fontSize: 25 * s,
                      lineHeight: (web ? 25 : 32) * s,
                      ...(web && {
                        marginTop: (tier === RewardsTier.CORE ? 5 : 4) * s,
                        letterSpacing: -1 * s,
                      }),
                      color,
                    }}
                  >
                    %
                  </Text>
                )}
              </View>
              <Text
                style={[
                  regular(s),
                  { color: `${content.accent}B3` },
                  web && { lineHeight: 15.4 * s },
                ]}
              >
                {stat.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function PerkIcon({
  icon,
  s,
  subscriptionRate,
}: {
  /** Named on the perk rather than taken from its row, so a filtered list keeps its glyphs. */
  icon: PerkIconName;
  s: number;
  subscriptionRate: string | null;
}) {
  if (icon === 'yield')
    return (
      <Image
        source={getAsset('images/rewards-tiers/v4/yield.svg')}
        style={{ width: 50 * s, height: 49.057 * s }}
        contentFit="contain"
      />
    );
  return (
    <View
      style={{
        width: 50 * s,
        height: 49.057 * s,
        borderRadius: 100,
        backgroundColor: 'rgba(255,255,255,0.1)',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {icon === 'card' || icon === 'rocket' || icon === 'globe' ? (
        <View style={{ transform: [{ scale: s }] }}>
          {icon === 'card' ? (
            <CoreCardPerkIcon />
          ) : icon === 'rocket' ? (
            <CoreRocketPerkIcon />
          ) : (
            <CoreGlobePerkIcon />
          )}
        </View>
      ) : icon === 'fx' ? (
        <Image
          source={getAsset('images/rewards-tiers/v4/fx.svg')}
          contentFit="contain"
          transition={0}
          accessible={false}
          style={{ position: 'absolute', left: 12 * s, top: 12 * s, width: 26 * s, height: 26 * s }}
        />
      ) : icon === 'airline' ? (
        <Image
          source={getAsset('images/rewards-tiers/v4/airline.svg')}
          contentFit="contain"
          transition={0}
          accessible={false}
          style={{
            position: 'absolute',
            left: 11.65 * s,
            top: 11.647 * s,
            width: 26.699 * s,
            height: 26.7015 * s,
          }}
        />
      ) : icon === 'subscription' ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          <Text
            style={{
              fontFamily: 'MonaSans_300Light',
              fontSize: 22.62 * s,
              lineHeight: 25 * s,
              color: '#FFFFFF',
            }}
          >
            {subscriptionRate?.replace('%', '')}
          </Text>
          <Text
            style={{
              fontFamily: 'MonaSans_300Light',
              fontSize: 12.675 * s,
              lineHeight: 20 * s,
              color: '#FFFFFF',
            }}
          >
            %
          </Text>
        </View>
      ) : (
        <Image
          source={getAsset('images/rewards-tiers/v4/cap.svg')}
          style={{ width: 26.1729 * s, height: 25.7073 * s }}
          contentFit="contain"
        />
      )}
    </View>
  );
}

function PerkBadge({ label, s }: { label: string; s: number }) {
  return (
    <View
      style={{
        paddingHorizontal: 6 * s,
        paddingVertical: 1 * s,
        borderRadius: 100,
        backgroundColor: GREEN_FILL,
      }}
    >
      <Text
        style={{
          fontFamily: 'MonaSans_500Medium',
          fontSize: 11 * s,
          lineHeight: 14 * s,
          color: GREEN,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function PerksPanel({
  tier,
  s,
  benefits,
  band,
  cardFx,
}: {
  tier: RewardsTier;
  s: number;
  benefits?: TierBenefits;
  /** This tier's cashback band, for a user on bands: Prime's cap perk becomes the band. */
  band?: CashbackBandsTier;
  /** This tier's card FX price, when this user is shown it. Leads the card as its own perk. */
  cardFx?: TierCardFx;
}) {
  const content = tierPresentationContent(tier, benefits, band);
  const fxPerk = cardFxPerk(cardFx);
  const perks: TierPerk[] = fxPerk ? [fxPerk, ...content.perks] : content.perks;

  return (
    <Panel s={s}>
      <View style={{ paddingHorizontal: 19 * s }}>
        {perks.map((perk, index) => (
          <View key={perk.title}>
            {index > 0 && (
              <View style={[styles.divider, { backgroundColor: 'rgba(255,255,255,0.08)' }]} />
            )}
            <View
              style={{
                minHeight: 89.33 * s,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 13 * s,
                paddingVertical: 12 * s,
              }}
            >
              <PerkIcon icon={perk.icon} s={s} subscriptionRate={content.subscriptionRate} />
              <View style={{ flex: 1, gap: 3 * s }}>
                {perk.badge ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 * s }}>
                    <Text style={[medium(s), { flexShrink: 1 }]}>{perk.title}</Text>
                    <PerkBadge label={perk.badge} s={s} />
                  </View>
                ) : (
                  <Text style={medium(s)}>{perk.title}</Text>
                )}
                <Text style={regular(s)}>{perk.description}</Text>
              </View>
            </View>
          </View>
        ))}
      </View>
    </Panel>
  );
}

/**
 * The tier a locked category's pill names.
 *
 * Read from what each tier actually earns, so re-pricing a category in the
 * admin portal moves the label with it — Airlines says "Ultra" because Prime's
 * rate on it is 0 today, not because the app believes Airlines is an Ultra
 * perk. Falls back to that reading of the design when the benefits for the
 * other tiers have not loaded, or on a backend that sends no per-category
 * rates at all.
 */
const lockedLabel = (key: string, tier: RewardsTier, allBenefits?: TierBenefits[]): string => {
  const unlocks = allBenefits?.length ? unlockTierForCategory(key, allBenefits) : undefined;
  if (unlocks) return TIER_LABELS[unlocks];

  // Nothing loaded to read it from: name the tier above this one, which is the
  // only honest guess and holds for any category rather than the two the
  // design happened to ship.
  return TIER_LABELS[tier === RewardsTier.CORE ? RewardsTier.PRIME : RewardsTier.ULTRA];
};

/** How one category row draws itself. */
interface CategoryArtwork {
  label: string;
  /** Logo badges, for a category drawn as a stack of brands. */
  brands: SubscriptionBrand[];
  /** A single artwork strip, for a category drawn as one image. */
  asset: AssetPath | null;
  assetWidth: number;
}

/** A subscription category, drawn from the shared brand list. */
const brandRow = (key: string): CategoryArtwork => {
  const category = SUBSCRIPTION_CATEGORIES.find(entry => entry.key === key);

  return {
    label: category?.label ?? key,
    brands: category?.brands ?? [],
    asset: null,
    assetWidth: 0,
  };
};

/**
 * How each category draws on this panel: brand badges for the subscription
 * categories, a single artwork strip for Rides and Airlines.
 *
 * Keyed by the category keys the API sends, and only the ones this screen has
 * artwork for. Categories added in the admin portal still draw their API
 * labels and rates, with no local artwork.
 */
const CATEGORY_ARTWORK: Record<CashbackCategoryKey, CategoryArtwork> = {
  ai: brandRow('ai'),
  streaming: brandRow('streaming'),
  music: brandRow('music'),
  gaming: brandRow('gaming'),
  rides: {
    label: 'Rides',
    brands: [],
    asset: 'images/rewards-tiers/v4/rides.png',
    assetWidth: 86,
  },
  airlines: {
    label: 'Airlines',
    brands: [],
    asset: 'images/rewards-tiers/v4/airlines.png',
    assetWidth: 106,
  },
};

/** "No monthly cap", beside the Cashback title for a user on bands (Figma 31651:18017). */
function NoMonthlyCapChip({ s }: { s: number }) {
  return (
    <View
      style={{
        borderRadius: 100,
        backgroundColor: 'rgba(148,242,127,0.12)',
        paddingHorizontal: 10 * s,
        paddingVertical: 4 * s,
        // Drawn over the title row's padding, so the divider under it stays put.
        marginVertical: -4 * s,
      }}
    >
      <Text
        style={{
          fontFamily: 'MonaSans_500Medium',
          fontSize: 13 * s,
          lineHeight: 18 * s,
          color: GREEN,
        }}
      >
        No monthly cap
      </Text>
    </View>
  );
}

/**
 * The tier's bands (Figma 31651:18065-18076): its full rate on the first part
 * of a month's spend, the base rate on the rest. Every figure is the API's.
 */
function CashbackBandRows({
  band,
  baseRate,
  s,
}: {
  band: CashbackBandsTier;
  baseRate: number;
  s: number;
}) {
  const limit = formatBandUsd(band.limitUsd);
  const caption = [
    regular(s),
    { fontSize: 13 * s, lineHeight: 16 * s, color: 'rgba(255,255,255,0.5)' },
  ];
  const row = {
    minHeight: 55 * s,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: 10 * s,
  };

  return (
    <>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          marginTop: 12 * s,
          marginBottom: 2 * s,
        }}
      >
        <Text style={caption}>On your monthly spend</Text>
        <Text style={caption}>Cashback rate</Text>
      </View>
      <View style={row}>
        <Text style={[medium(s), { flexShrink: 1 }]}>{`First ${limit}`}</Text>
        <ValuePill s={s} value={formatBandRate(band.fullRate)} />
      </View>
      <View style={row}>
        <Text style={[medium(s), { flexShrink: 1 }]}>
          On the rest
          <Text style={{ color: 'rgba(255,255,255,0.5)' }}>{` (${limit}+)`}</Text>
        </Text>
        <ValuePill s={s} value={formatBandRate(baseRate)} />
      </View>
      <View
        style={[
          styles.divider,
          { backgroundColor: 'rgba(255,255,255,0.08)', marginTop: 1 * s, marginBottom: 4 * s },
        ]}
      />
    </>
  );
}

function CashbackPanel({
  tier,
  s,
  benefits,
  allBenefits,
  campaign,
  band,
  baseRate,
}: {
  tier: RewardsTier;
  s: number;
  campaign?: BlackFridayOffer;
  benefits?: TierBenefits;
  /** Every tier's benefits, for the tier named on a locked category's pill. */
  allBenefits?: TierBenefits[];
  /**
   * This tier's cashback band, for a user the backend has put on bands: the
   * bands table and "No monthly cap" replace the single "Every purchase" rate.
   */
  band?: CashbackBandsTier;
  /** The rate after the band, shared by every tier. */
  baseRate?: number;
}) {
  // Resolved once, in `tierPresentationContent`, off the same function the
  // subscription sheet uses — so the two screens cannot quote different rates
  // for the same category. A category an admin has paused is absent and gets
  // no row; one this tier simply does not earn on arrives at 0 and keeps its
  // locked row, which is the upsell.
  const { subscriptionCategories: categories } = tierPresentationContent(tier, benefits);
  const bands = band && baseRate !== undefined ? { band, baseRate } : undefined;
  // The campaign's promotional rate, never set for a cardholder on bands.
  const promotion = promotionalCashback(campaign);

  return (
    <Panel title="Cashback" s={s} accessory={bands ? <NoMonthlyCapChip s={s} /> : undefined}>
      <View style={{ paddingHorizontal: 19 * s, paddingTop: 9 * s, paddingBottom: 9 * s }}>
        {/* On bands the bands table replaces this row, and no campaign rate
            applies: bands carry their own rates (see `blackFridayOfferForBands`). */}
        {!bands && (
          <View
            style={{
              minHeight: 55 * s,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={medium(s)}>Every purchase</Text>
              {!!promotion && (
                <Text style={[regular(s), { color: BLACK_FRIDAY_GOLD, fontSize: 12 * s }]}>
                  Black Friday week
                  {campaign?.cashbackCap ? ` · up to ${campaign.cashbackCap} a month` : ''}
                </Text>
              )}
            </View>
            <ValuePill
              s={s}
              gold={!!promotion}
              struckValue={promotion ? '5%' : undefined}
              value={promotion ? `${promotion}%` : formatTierCashbackRate(tier)}
            />
          </View>
        )}
        {bands ? <CashbackBandRows band={bands.band} baseRate={bands.baseRate} s={s} /> : null}
        {categories.map(category => {
          // Artwork is the one thing the API cannot supply, so an unknown
          // category draws its API label and no logos rather than being
          // dropped from a panel the backend is paying on.
          const art = hasCategoryArtwork(category.key)
            ? CATEGORY_ARTWORK[category.key]
            : { label: category.label, brands: [], asset: null, assetWidth: 0 };
          const locked = category.rate <= 0;
          const visibleBrandLimit =
            category.key === 'music' ? 3 : category.key === 'streaming' ? 4 : art.brands.length;
          const visibleBrands = art.brands.slice(0, visibleBrandLimit);
          const additionalBrandCount = art.brands.length - visibleBrands.length;

          return (
            <View
              key={category.key}
              style={{ minHeight: 55 * s, flexDirection: 'row', alignItems: 'center' }}
            >
              <View
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8 * s,
                  opacity: locked ? 0.5 : 1,
                }}
              >
                <Text style={medium(s)}>{art.label}</Text>
                {art.asset ? (
                  <Image
                    source={getAsset(art.asset)}
                    style={{ width: art.assetWidth * s, height: 26 * s }}
                    contentFit="contain"
                  />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    {visibleBrands.map((brand, i) => (
                      <SubscriptionBrandBadge
                        key={brand.name}
                        brand={brand}
                        size={26 * s}
                        overlap={i ? -6 * s : undefined}
                        ring
                      />
                    ))}
                    {additionalBrandCount > 0 && (
                      <View
                        accessible
                        accessibilityLabel={`${additionalBrandCount} more ${art.label.toLowerCase()} services`}
                        style={{
                          width: 26 * s,
                          height: 26 * s,
                          marginLeft: -6 * s,
                          borderRadius: 13 * s,
                          backgroundColor: '#1C1C1C',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <View
                          style={{
                            width: 22 * s,
                            height: 22 * s,
                            borderRadius: 11 * s,
                            backgroundColor: '#333333',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: 'MonaSans_500Medium',
                              fontSize: 12 * s,
                              lineHeight: 14 * s,
                              color: 'rgba(255,255,255,0.7)',
                            }}
                          >
                            +{additionalBrandCount}
                          </Text>
                        </View>
                      </View>
                    )}
                  </View>
                )}
              </View>
              <ValuePill
                value={
                  locked
                    ? lockedLabel(category.key, tier, allBenefits)
                    : formatCashbackRate(category.rate)
                }
                s={s}
                locked={locked}
              />
            </View>
          );
        })}
      </View>
    </Panel>
  );
}

/**
 * Under the "Hold in Earn" row: how far the user is, where the track stands, and
 * — when the next step is putting money in — the way to Earn's deposit. Every
 * figure is the backend's; the progress bar is the one the points card uses.
 */
function BalanceRouteStatus({
  track,
  balance,
  s,
  onAddToEarn,
}: {
  track: TierBalanceTrackDto;
  balance: TierBalanceRouteDto;
  s: number;
  onAddToEarn?: (track: TierBalanceTrackDto) => void;
}) {
  const progress = trackProgress(track, balance);
  const name = TIER_LABELS[track.tier];
  return (
    <View style={{ paddingBottom: 12 * s, gap: 9 * s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * s }}>
        <PointsProgress percent={progress.percent} />
        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          {progress.value ? (
            <Text style={[medium(s), { fontFamily: 'MonaSans_400Regular' }]}>{progress.value}</Text>
          ) : null}
          <Text style={[regular(s), { fontSize: 16 * s, lineHeight: 18 * s }]}>
            {progress.target}
          </Text>
        </View>
      </View>
      <Text style={medium(s)}>{trackStatusLine(track, balance)}</Text>
      <Text style={regular(s)}>{`Every ${name} benefit, except Yield boost.`}</Text>
      {onAddToEarn && trackNeedsTopUp(track) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Add to Earn to ${track.status === 'grace' ? 'keep' : 'unlock'} ${name}`}
          onPress={() => onAddToEarn(track)}
          className="mt-[9px] h-[35px] w-[129px] items-center justify-center self-start rounded-full bg-[#94F27F] transition-all active:scale-95 active:opacity-80"
        >
          <Text
            className="font-semibold text-black"
            style={{ fontFamily: 'MonaSans_600SemiBold', fontSize: 16, lineHeight: 20 }}
          >
            Add to Earn
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function TierBenefitsPage({
  tier,
  active,
  width,
  topInset,
  bottomInset,
  subtitle,
  current,
  position,
  fees,
  benefits,
  allBenefits,
  offer,
  contracts,
  blackFriday,
  showUpgradeSpace,
  showCardFx,
  balance,
  balanceTrack,
  onAddToEarn,
  cashbackBands,
  purchaseLimit,
}: {
  tier: RewardsTier;
  active: boolean;
  width: number;
  topInset: number;
  bottomInset: number;
  subtitle: ReactNode;
  current: boolean;
  position: SharedValue<number>;
  fees?: TierFees;
  benefits?: TierBenefits;
  /**
   * Every tier's benefits, not just this page's. A locked category's pill
   * names the tier that would unlock it, which is a question only the other
   * tiers' rates can answer.
   */
  allBenefits?: TierBenefits[];
  offer?: TierOffer;
  /** The membership's contracts, which decide whether the cash price is one that can be paid. */
  contracts?: Pick<TierMembershipContracts, 'billingTokenAddress' | 'revenueTreasuryAddress'>;
  blackFriday?: BlackFridayOffer;
  showUpgradeSpace: boolean;
  /**
   * Whether this user is quoted the card FX price — the perk, the Fees & Caps
   * row and the footnote. Off for Rain cardholders, who keep Rain's own fee;
   * see `showsCardFxPricing`.
   */
  showCardFx: boolean;
  /**
   * The "Hold in Earn" route and this tier's track on it, for a user the route
   * is staged to. Absent, the page shows nothing of it.
   */
  balance?: TierBalanceRouteDto | null;
  balanceTrack?: TierBalanceTrackDto;
  onAddToEarn?: (track: TierBalanceTrackDto) => void;
  /**
   * The signed-in user's cashback bands, when the backend has put them on
   * bands. Every tier's page then shows that tier's band and "No cap"; absent,
   * the page is today's, caps and all.
   */
  cashbackBands?: RewardsCashbackBands;
  /**
   * The cardholder's per-purchase cashback limit, active or upcoming. It is
   * the user's own, not the tier's, so every page carries the same footnote.
   */
  purchaseLimit?: PurchaseLimitNotice;
}) {
  const s = scaleFor(width);
  const table = tierPresentationFees(tier, fees);
  const cashbackBand = cashbackBandForTier(cashbackBands, tier);
  const cardFx = showCardFx ? fees?.cardFx : undefined;
  // `fx` is the on-top FX fee product, which is off; the card FX price that
  // replaces it on Wirex is its own row, from `fees.cardFx`.
  const visibleFeeLines = withCardFxRow(
    table.lines.filter(line => line.key !== 'fx'),
    cardFx,
  );
  const time = useReferralCountdown(blackFriday?.endsAt);
  const sale = time?.isElapsed ? undefined : blackFriday;
  const countdown = time ? `ENDS IN ${time.label.toUpperCase()}` : '';
  const discount = sale ? Math.round((1 - sale.saleUsd / sale.beforeUsd) * 100) : 0;
  const standardOffers = tierOfferRows(offer, contracts, balance ? balanceTrack : undefined);
  // `plain` marks a row shown at its regular price during the sale, which is
  // drawn without the sale's gold.
  const offers: (TierOfferRow & { plain?: boolean })[] = sale
    ? [
        {
          label: 'Annual membership',
          value: `${formatPriceUsd(sale.saleUsd)}/year`,
          listValue: formatPriceUsd(sale.beforeUsd),
        },
        // The campaign row knows only the sale's figures. An invite discount
        // on the lock keeps its own row, which strikes the full lock through
        // and says whose invite it is. A lock the sale does not lower
        // (`blackFridayOffer` leaves it out) is offered as it always is,
        // plain, rather than dressed as a sale price or dropped — except on a
        // tier the user already holds, which has nothing left to lock for.
        ...(sale.lockFuse && !offerLockInviteDiscount(offer)
          ? [
              {
                label: 'Or lock FUSE',
                value: `${formatBlackFridayFuse(sale.lockFuse)} FUSE`,
                listValue: sale.beforeFuse ? formatBlackFridayFuse(sale.beforeFuse) : undefined,
              },
            ]
          : offer?.held
            ? []
            : standardOffers
                .filter(row => !row.balanceTrack && /lock FUSE$/i.test(row.label))
                .map(row => ({
                  ...row,
                  label: 'Or lock FUSE',
                  plain: !offerLockInviteDiscount(offer),
                }))),
        ...standardOffers.filter(row => row.balanceTrack),
      ]
    : standardOffers;
  const showsOffers = tier !== RewardsTier.CORE && offers.length > 0;
  // The card FX note, then — on bands — the cashback rule in full (Figma
  // 31651:18531-18532), then the per-purchase limit, 7pt apart.
  const footnoteLines = [
    cardFx ? CARD_FX_FOOTNOTE : null,
    cashbackBand && cashbackBands
      ? cashbackBandsFootnote(cashbackBand, cashbackBands.baseRate)
      : null,
    purchaseLimit ? purchaseLimitSentence(purchaseLimit) : null,
  ].filter((line): line is string => line !== null);
  const pageFootnotes = footnoteLines.length
    ? footnoteLines.map((line, index) => (
        <Text
          key={line}
          style={[
            footnote(s),
            // Directly under Fees & Caps when an offer panel follows it; after the
            // asterisk note at the foot of the page when nothing does.
            index > 0
              ? { marginTop: 7 * s }
              : showsOffers
                ? { marginTop: 16 * s }
                : { marginTop: 6 * s },
            showsOffers && index === footnoteLines.length - 1 && { marginBottom: 5 * s },
          ]}
        >
          {line}
        </Text>
      ))
    : null;
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const entrance = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    entrance.value = reduceMotion
      ? 1
      : focused
        ? withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) })
        : 0;
    return () => cancelAnimation(entrance);
  }, [entrance, focused, reduceMotion]);

  const index = [RewardsTier.CORE, RewardsTier.PRIME, RewardsTier.ULTRA].indexOf(tier);
  const contentMotion = useAnimatedStyle(() => {
    const distance = reduceMotion ? 0 : Math.min(1, Math.abs(-position.value / width - index));
    const fade = distance * distance * (3 - 2 * distance);
    return {
      opacity: entrance.value * (1 - fade),
      transform: [{ translateY: ((1 - entrance.value) * 28 + fade * 28) * s }],
    };
  });
  return (
    <View
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      aria-hidden={!active}
      style={{ width, paddingBottom: bottomInset + (showUpgradeSpace ? 150 : 48) * s }}
    >
      <View style={{ height: topInset + 463 * s }}>
        {sale && (
          <View style={{ position: 'absolute', top: topInset + 67 * s, left: 0, right: 0 }}>
            <BlackFridayChip
              scale={s}
            >{`BLACK FRIDAY · ${discount}% OFF · ${countdown}`}</BlackFridayChip>
          </View>
        )}
        <Text
          accessibilityRole="header"
          style={{
            position: 'absolute',
            top: topInset + 102 * s,
            left: 0,
            right: 0,
            fontFamily: 'MonaSans_400Regular',
            fontSize: 30 * s,
            lineHeight: 32.4 * s,
            letterSpacing: -0.6 * s,
            color: '#FFFFFF',
            textAlign: 'center',
          }}
        >
          {TIER_PRESENTATION[tier].headline}
        </Text>
        <View
          style={{
            position: 'absolute',
            top: topInset + 174 * s,
            left: 0,
            right: 0,
            alignItems: 'center',
          }}
        >
          {sale ? (
            <BlackFridayTierPrice offer={sale} scale={s} />
          ) : current ? (
            <View
              style={{
                borderRadius: 100,
                backgroundColor: 'rgba(148,242,127,0.12)',
                paddingHorizontal: 12 * s,
                paddingVertical: 6 * s,
              }}
            >
              <Text style={[regular(s), { fontFamily: 'MonaSans_500Medium', color: '#94F27F' }]}>
                Your current tier
              </Text>
            </View>
          ) : (
            subtitle
          )}
        </View>
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: topInset, left: 0, right: 0, bottom: 0 }}
        >
          <TierCardArtwork tier={tier} s={s} active={active} position={position} width={width} />
        </View>
      </View>
      <Animated.View testID={`tier-benefits-content-${tier}`} style={contentMotion}>
        <StatsBand
          tier={tier}
          s={s}
          benefits={benefits}
          band={cashbackBand}
          campaignCashback={promotionalCashback(sale)}
        />
        {sale && (
          <BlackFridayTierPanel
            offer={sale}
            tierName={TIER_LABELS[tier]}
            countdown={countdown}
            scale={s}
          />
        )}
        <PerksPanel tier={tier} s={s} benefits={benefits} band={cashbackBand} cardFx={cardFx} />
        <CashbackPanel
          tier={tier}
          s={s}
          benefits={benefits}
          allBenefits={allBenefits}
          campaign={sale}
          band={cashbackBand}
          baseRate={cashbackBands?.baseRate}
        />
        <Panel title="Fees & Caps" s={s}>
          <View style={{ paddingHorizontal: 19 * s, paddingVertical: 8 * s }}>
            {visibleFeeLines.map(line => (
              <View
                key={line.key}
                style={{
                  minHeight: 52 * s,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10 * s,
                }}
              >
                <Text
                  style={[
                    medium(s),
                    {
                      flex: 1,
                      fontFamily:
                        line.key === 'virtual_card' ? 'MonaSans_500Medium' : 'MonaSans_600SemiBold',
                    },
                  ]}
                >
                  {line.label}
                </Text>
                <ValuePill
                  value={line.key === 'virtual_card' ? `${line.value}*` : line.value}
                  s={s}
                  highlight={line.highlight}
                />
              </View>
            ))}
            <View
              style={{
                minHeight: 52 * s,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10 * s,
              }}
            >
              <Text style={[medium(s), { fontFamily: 'MonaSans_600SemiBold' }]}>Cashback cap</Text>
              {cashbackBand ? (
                // Bands have no monthly cap (Figma 31651:17820).
                <ValuePill value="No cap" s={s} highlight />
              ) : (
                <Text style={[medium(s), { textAlign: 'right', flexShrink: 1 }]}>
                  {table.cashbackCap}
                </Text>
              )}
            </View>
          </View>
        </Panel>
        {showsOffers && pageFootnotes}
        {showsOffers && (
          <Panel
            title={`Get ${TIER_LABELS[tier]}`}
            s={s}
            accessory={sale && <BlackFridayChip scale={s}>{`SAVE ${discount}%`}</BlackFridayChip>}
          >
            <View style={{ paddingHorizontal: 20 * s, paddingTop: 4 * s, paddingBottom: 8 * s }}>
              {offers.map((row, index) => (
                <View key={row.label}>
                  <View
                    style={[
                      {
                        minHeight: 52 * s,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10 * s,
                      },
                      sale && tier === RewardsTier.PRIME && index > 0 && styles.offerRowDivider,
                    ]}
                  >
                    <Text style={[medium(s), { fontFamily: 'MonaSans_400Regular' }]}>
                      {row.label}
                    </Text>
                    <ValuePill
                      value={row.value}
                      struckValue={row.listValue}
                      gold={!!sale && !row.balanceTrack && !row.plain}
                      s={s}
                    />
                  </View>
                  {row.note ? (
                    <Text
                      style={[
                        regular(s),
                        {
                          fontSize: 13 * s,
                          lineHeight: 16 * s,
                          color: 'rgba(255,255,255,0.5)',
                          textAlign: 'right',
                          marginTop: -6 * s,
                          marginBottom: 10 * s,
                        },
                      ]}
                    >
                      {row.note}
                    </Text>
                  ) : null}
                  {row.balanceTrack && balance ? (
                    <BalanceRouteStatus
                      track={row.balanceTrack}
                      balance={balance}
                      s={s}
                      onAddToEarn={onAddToEarn}
                    />
                  ) : null}
                </View>
              ))}
            </View>
          </Panel>
        )}
        <Text style={[footnote(s), { marginTop: 23 * s }]}>
          * Some charges apply for select countries
        </Text>
        {!showsOffers && pageFootnotes}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.1)' },
  offerRowDivider: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
});
