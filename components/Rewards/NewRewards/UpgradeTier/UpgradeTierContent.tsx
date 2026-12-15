import { useEffect, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { formatUnits } from 'viem';
import { fuse } from 'viem/chains';

import Loading from '@/components/Loading';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { WalletTokenButton } from '@/components/WalletTokenSelector';
import { CHAIN_NAMES } from '@/constants/chains';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useMaxAPY } from '@/hooks/useAnalytics';
import { useNativePriceUsd } from '@/hooks/useNativePriceUsd';
import { useRewardsUserData, useTierBenefits } from '@/hooks/useRewards';
import { useTierMembership, useTierUpgradeChainState } from '@/hooks/useTierMembership';
import { useCashPayment } from '@/hooks/useTierUpgradeFunding';
import { track } from '@/lib/analytics';
import { cashbackBandForTier, resolveCashbackBands } from '@/lib/cashbackBands';
import { openHelpLink } from '@/lib/help/links';
import { lockTokenRow } from '@/lib/lockTokenRows';
import {
  availableLockAssets,
  canPayLockWith,
  lockPaymentBalance,
  resolveLockAsset,
} from '@/lib/tierLockPayment';
import { getTierDisplayName } from '@/lib/tierNames';
import {
  availableRoutes,
  canAffordUpgrade,
  findOffer,
  formatFuse,
  formatFuseHeld,
  formatFuseShortfall,
  formatLockDuration,
  formatLockInviteDiscount,
  formatMembershipDate,
  formatPriceUsd,
  formatUsd,
  formatUsdHeld,
  isOfferOnSale,
  isTierOnTrial,
  membershipDateLabel,
  nextPurchasableTier,
  offerFirstYearFeeUsd,
  offerInviteDiscount,
  offerLockInviteDiscount,
  offerPaymentMode,
  remainingFuseForTier,
} from '@/lib/tierUpgrade';
import { tokenAmount, tokenUsd } from '@/lib/tierUpgradeFunding';
import { RewardsTier, VaultType } from '@/lib/types';
import { formatNumber } from '@/lib/utils';
import { useTierUpgradeStore } from '@/store/useTierUpgradeStore';

import TierDetailRow from './TierDetailRow';
import TierPrice from './TierPrice';
import TierReplacementNotice from './TierReplacementNotice';
import { findTierBenefits, resolveTierUpgradeBenefits } from './tierUpgradeBenefits';
import UpgradeRouteSwitch from './UpgradeRouteSwitch';
import UpgradeTierHeroCard from './UpgradeTierHeroCard';

import type { TierUpgradeRoute } from '@/lib/tierUpgrade';
import type { UpgradeTopUpContext } from '@/store/useDepositStore';

interface UpgradeTierContentProps {
  onRouteSelected?: (route: TierUpgradeRoute, changed: boolean) => void;
  onTopUp: (context?: UpgradeTopUpContext) => void;
}

/** Where "Learn more" and "How to earn points?" send the user. */
export const MEMBERSHIP_HELP_URL =
  'https://support.solid.xyz/en/articles/15613716-solid-rewards-terms-and-conditions';

/**
 * Buying a tier: what it costs by each route, what the user has, and one action.
 *
 * This step does not buy anything itself. Its whole job is to get the user to
 * the point where one press is unambiguous — which is why the CTA is either
 * "Top up" or "Review upgrade" and never both, and why the review is a separate
 * step: committing soFUSE for a year is worth a second look at the term before
 * the passkey prompt.
 *
 * Which tier is being bought is decided before this opens — by the tab on the
 * benefits pager, or by the "Join … Club" card. There is deliberately no tier
 * switch here: two switchers for one choice is two places to read a different
 * answer from, and the benefits pager is the one with the tier's case laid out
 * beside it.
 */
const UpgradeTierContent = ({ onRouteSelected, onTopUp }: UpgradeTierContentProps) => {
  const { data: membership, isLoading } = useTierMembership();
  const { data: tierBenefits } = useTierBenefits();
  // Only whether this user is on cashback bands, so the cached copy is enough.
  const { data: rewardsData } = useRewardsUserData({ enabled: false });
  const { data: chain } = useTierUpgradeChainState(membership?.contracts);
  const { maxAPY: fuseSavingsApy } = useMaxAPY(VaultType.FUSE);
  const requestedTier = useTierUpgradeStore(state => state.tier);
  const route = useTierUpgradeStore(state => state.route);
  const fusePriceUsd = useNativePriceUsd(fuse.id, 'fusePriceUsd', route === 'lock');
  const setRoute = useTierUpgradeStore(state => state.setRoute);
  const review = useTierUpgradeStore(state => state.review);
  const selectToken = useTierUpgradeStore(state => state.selectToken);
  const chosenAsset = useTierUpgradeStore(state => state.lockAsset);
  const close = useTierUpgradeStore(state => state.close);
  const showFunding = useTierUpgradeStore(state => state.showFunding);

  // The tier the opener named, else the cheapest they do not already hold — so
  // an "Upgrade" press from a screen that has no idea which tier it means still
  // lands somewhere useful.
  const tier = requestedTier ?? nextPurchasableTier(membership);

  const offer = tier ? findOffer(membership, tier) : undefined;
  // Memoised because the effect below depends on it: a fresh array every render
  // would re-run the effect every render for no reason. The contracts decide
  // whether an upgrade paid by transfer can be built at all.
  const contracts = membership?.contracts;
  const routes = useMemo(() => availableRoutes(offer, contracts), [offer, contracts]);
  // Called up here with the rest of the hooks: the early returns below would
  // otherwise change how many run from one render to the next.
  const payment = useCashPayment({
    membership,
    chain,
    feeUsd: offerFirstYearFeeUsd(offer) ?? 0,
    paymentMode: offer ? offerPaymentMode(offer) : undefined,
  });

  // Settles on a route once the offer is known, and re-settles if the one in
  // hand stops being available — a tier taken off cash sale while the modal is
  // open must not leave a "Cash" tab selected that cannot be completed.
  //
  // Except while an upgrade paid by transfer awaits confirmation. Its money is
  // already at the treasury, and pressing on along the cash route is the only
  // way this screen confirms it — which needs no treasury, module or price, so
  // cash being switched off since must not take that route away. It is kept if
  // selected, and chosen when nothing is yet (the modal opened afresh); a user
  // who picks the lock instead is left on it.
  const { awaitingConfirm } = payment;
  useEffect(() => {
    if (awaitingConfirm && (!route || route === 'cash')) {
      if (route !== 'cash') setRoute('cash');
      return;
    }
    if (routes.length === 0) return;
    if (route && routes.includes(route)) return;
    setRoute(routes[0]);
  }, [route, routes, setRoute, awaitingConfirm]);

  useEffect(() => {
    if (tier) track(TRACKING_EVENTS.TIER_UPGRADE_OPENED, { tier });
  }, [tier]);

  if (isLoading) return <Loading />;

  // Nothing to sell: the routes are switched off, or the user already holds
  // everything. Either way this is the wrong thing to be looking at. A route
  // held over from before is no route at all once it stops being on offer — a
  // "Cash" tab kept after the treasury went would sell what cannot be paid.
  // Cash with a payment awaiting confirmation is the exception: it sells
  // nothing, it only confirms what was paid (see the effect above) — so
  // neither cash nor memberships as a whole being switched off since takes it
  // away. The money is at the treasury either way, and this is the way to the
  // review that confirms it.
  const cashConfirmOnly = route === 'cash' && awaitingConfirm;
  const routeOnOffer = !!route && (routes.includes(route) || cashConfirmOnly);
  if (
    !membership ||
    (!membership.enabled && !cashConfirmOnly) ||
    !tier ||
    !offer ||
    !routeOnOffer
  ) {
    return (
      <UpgradeUnavailable
        message={
          membership?.currentTier === RewardsTier.ULTRA
            ? 'You are on the highest tier.'
            : 'Tier upgrades are not available right now.'
        }
        onClose={close}
      />
    );
  }

  // Opened on a tier the user already holds — a stale entry point, or one they
  // bought in another tab. Offering it would price an upgrade at nothing and
  // hand the review step zero soFUSE to lock.
  if (offer.held) {
    return (
      <UpgradeUnavailable
        message={`You already hold ${getTierDisplayName(tier)}.`}
        onClose={close}
      />
    );
  }

  // A tier a trial is lending is being kept, not gained — see `isTierOnTrial`.
  const keeping = isTierOnTrial(membership, tier);
  const benefits = resolveTierUpgradeBenefits(
    findTierBenefits(tierBenefits, tier),
    cashbackBandForTier(resolveCashbackBands(rewardsData), tier),
  );
  const dateLabel = membershipDateLabel(membership);
  const remainingFuse = remainingFuseForTier(offer, membership.lock.lockedFuse);
  const lockInviteDiscount = offerLockInviteDiscount(offer);
  const availableUsdc = chain?.usdcAmount ?? 0;

  /**
   * Everything the lock could be paid from, all of it priced in FUSE.
   *
   * soFUSE goes through the vault's rate; native FUSE and WFUSE do not, because
   * the wrapper holds exactly its own total supply and one WFUSE is one FUSE.
   */
  const balances = {
    sofuse: chain?.fuse ?? 0,
    native: chain?.nativeFuse ?? 0,
    wrapped: chain?.wrappedFuse ?? 0,
  };
  // FUSE and WFUSE are only payable because the zap deposits and locks in one
  // transaction. Without it the only thing that can be locked is Savings, and
  // the picker collapses to that one row.
  const zapAvailable = Boolean(membership.contracts.lockZapAddress);
  const paymentAsset = resolveLockAsset(chosenAsset, zapAvailable);
  const paymentBalanceFuse = lockPaymentBalance(paymentAsset, balances);
  // soFUSE is a yield-bearing share token. Its FUSE value decides affordability,
  // but a row named "Balance" must show the number of tokens the user holds.
  const paymentTokenBalance =
    paymentAsset === 'soFUSE' ? Number(formatUnits(chain?.shares ?? 0n, 18)) : paymentBalanceFuse;
  // Built by the same helper the picker's rows come from, so the chip here and
  // the row the user tapped there cannot disagree about a ticker or an icon.
  // No price: this chip has no dollar column to fill.
  const paymentToken = lockTokenRow({
    asset: paymentAsset,
    balances,
    chainId: membership.contracts.chainId,
    addresses: membership.contracts,
  });
  // Measured against the token that is actually paying, which is the one the
  // row above the shortfall names.
  const shortfallFuse = Math.max(0, remainingFuse - paymentBalanceFuse);

  // The cash route pays from whichever token the row above names, and only
  // falls back to the Fuse-only check when the backend has not said which USDC
  // it bills in — an older backend, which has no bridged route to offer. An
  // upgrade already paid by transfer and not yet confirmed goes on to the
  // review whatever the balance, which only confirms it.
  const affordable =
    route === 'cash'
      ? payment.awaitingConfirm ||
        (payment.billingTokenAddress
          ? payment.affordable
          : canAffordUpgrade({
              route,
              offer,
              lockedFuse: membership.lock.lockedFuse,
              availableFuse: balances.sofuse,
              availableUsdc,
            }))
      : canPayLockWith(paymentAsset, remainingFuse, balances);
  // A bridged payment already on its way: the next step is to watch it land,
  // not to start a second one.
  const fundingInFlight = route === 'cash' && payment.funding.state === 'pending';
  const cashToken = payment.token;
  const cashChainName = cashToken ? (CHAIN_NAMES[cashToken.chainId] ?? 'another network') : '';
  const inFlightUsdc =
    payment.funding.state === 'pending' ? Number(payment.funding.swap.toAmount) || 0 : 0;

  const handleRoute = (next: typeof route) => {
    setRoute(next);
    onRouteSelected?.(next, next !== route);
    track(TRACKING_EVENTS.TIER_UPGRADE_ROUTE_SELECTED, { tier, route: next });
  };

  const handleTopUp = () => {
    // A cash upgrade needs USDC. For a FUSE lock, only soFUSE needs a Savings deposit.
    onTopUp(route === 'lock' ? { tier, depositToSavings: paymentAsset === 'soFUSE' } : undefined);
  };

  const handleReview = () => {
    track(TRACKING_EVENTS.TIER_UPGRADE_REVIEWED, { tier, route });
    review();
  };

  return (
    <View className="mx-auto w-full max-w-[414px]">
      <UpgradeTierHeroCard
        tier={tier}
        benefits={benefits}
        statusLabel={
          dateLabel && membership.currentTier === tier
            ? `${dateLabel.label} ${formatMembershipDate(dateLabel.date)}`
            : route === 'cash'
              ? 'Renews annually'
              : undefined
        }
      />

      {/* Any tier sold more than one way gets the choice; one sold one way
          has nothing to choose between, and the card below names the route. */}
      {routes.length > 1 && (
        <>
          <Text className="mb-3 mt-7 text-center text-[16px] leading-5 text-white/70">
            Upgrade tier with
          </Text>

          <UpgradeRouteSwitch routes={routes} selected={route} onSelect={handleRoute} />
        </>
      )}

      <View className="mt-5 overflow-hidden rounded-[20px] bg-[#1C1C1C]">
        {route === 'cash' ? (
          <>
            {/* The token first, as on the lock route: it decides the balance
                below and whether this is one signature or a bridge and two.
                Static when USDC on Fuse is the only thing the user holds. */}
            {payment.billingTokenAddress && cashToken ? (
              <TierDetailRow label="Pay with" withDivider>
                <WalletTokenButton
                  selectedToken={cashToken}
                  onPress={selectToken}
                  disabled={payment.tokens.length < 2}
                  tickerFontSize={16}
                />
              </TierDetailRow>
            ) : null}
            {/* During a sale the first year is cheaper and the renewals are
                not, so the regular fee is struck through and the line under
                it says what the membership renews at. */}
            <TierDetailRow label="Annual Fee" withDivider>
              <TierPrice
                priceUsd={offerFirstYearFeeUsd(offer)}
                listPriceUsd={offer.annualFeeUsd}
                secondaryValue={
                  isOfferOnSale(offer) && offer.annualFeeUsd !== null
                    ? offerInviteDiscount(offer)
                      ? `First year with ${offerInviteDiscount(offer)?.pct}% invite discount, then ${formatPriceUsd(offer.annualFeeUsd)}/year`
                      : `First year, then ${formatPriceUsd(offer.annualFeeUsd)}/year`
                    : undefined
                }
              />
            </TierDetailRow>
            {payment.payingFromFuse || !cashToken ? (
              <TierDetailRow
                label="Your balance"
                value={`${formatUsdHeld(availableUsdc).replace('$', '')} USDC`}
                secondaryValue={
                  fundingInFlight
                    ? `+ ${formatNumber(inFlightUsdc, 2)} USDC on its way`
                    : payment.coverUsd > 0
                      ? `Bridge fees covered: ${formatUsd(payment.coverUsd)}`
                      : undefined
                }
              />
            ) : (
              <TierDetailRow
                label="Your balance"
                value={`${formatNumber(tokenAmount(cashToken), 6)} ${cashToken.contractTickerSymbol}`}
                secondaryValue={`≈ ${formatUsd(tokenUsd(cashToken))} on ${cashChainName}`}
              />
            )}
          </>
        ) : (
          <>
            {/* The token comes first because it decides every number under
                it — which balance the cost is checked against, the shortfall,
                and the calls the Safe signs.

                Static when there is only one token on offer, which is what
                this shows while the zap is not deployed: a picker with one row
                is a label, and a chevron that opens nothing is a promise the
                screen cannot keep. */}
            <TierDetailRow label="Upgrade with" withDivider>
              <WalletTokenButton
                selectedToken={paymentToken}
                onPress={selectToken}
                disabled={availableLockAssets(zapAvailable).length < 2}
                showChainName={false}
                tickerFontSize={16}
              />
            </TierDetailRow>
            {/* With an invite discount the full lock is struck through
                beside it, as the annual fee is on the cash route. */}
            <TierDetailRow label="Amount" withDivider>
              <TierPrice
                priceUsd={remainingFuse}
                listPriceUsd={
                  lockInviteDiscount && remainingFuse === offer.lockFuse
                    ? lockInviteDiscount.fullLockFuse
                    : undefined
                }
                format={amount => `${formatFuse(amount)} FUSE`}
                secondaryValue={
                  [
                    formatLockInviteDiscount(offer),
                    fusePriceUsd > 0 ? formatUsd(remainingFuse * fusePriceUsd) : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || undefined
                }
              />
            </TierDetailRow>
            <TierDetailRow
              label="FUSE APY"
              value={fuseSavingsApy > 0 ? `${fuseSavingsApy.toFixed(1)}%` : '—'}
              valueClassName="text-[#94F27F]"
              tooltip="The FUSE Savings APY is based on recent vault performance and can change. It does not include a tier yield boost."
              tooltipAnalyticsContext="tier_upgrade_fuse_apy"
              withDivider
            />
            <TierDetailRow
              label="Lock duration"
              value={formatLockDuration(membership.lock.durationDays)}
              tooltip={`Your FUSE stays in Savings and keeps earning while locked for ${formatLockDuration(membership.lock.durationDays)}. It unlocks automatically when the term ends.`}
              tooltipAnalyticsContext="tier_upgrade_lock_duration"
              withDivider
            />
            {/* Keep the balance next to the funding action: the CTA below flips
                between "Review upgrade" and "Top up" based on this amount. */}
            <TierDetailRow
              label="Your balance"
              value={`${formatFuseHeld(paymentTokenBalance)} ${paymentAsset}`}
              secondaryValue={
                paymentAsset === 'soFUSE'
                  ? `≈ ${formatFuseHeld(paymentBalanceFuse)} FUSE`
                  : undefined
              }
            />
          </>
        )}
      </View>

      {/* Only the annual fee ends the membership it replaces; a lock sits
          alongside it. */}
      {route === 'cash' ? <TierReplacementNotice offer={offer} /> : null}

      <Text className="mt-6 text-center text-[15px] leading-5 text-white/50">
        {route === 'cash'
          ? `${keeping ? 'Keep' : 'Upgrade to'} the ${offer.tier === RewardsTier.ULTRA ? 'Ultra' : 'Prime'} tier with\nan annual fee${keeping ? ' after your trial' : ''}. ${
              !payment.payingFromFuse && cashToken
                ? `Your ${cashToken.contractTickerSymbol} on ${cashChainName} is moved to Fuse for you${
                    payment.coverPct > 0 ? ', and the bridge fees are on us' : ''
                  }. `
                : ''
            }`
          : paymentAsset === 'soFUSE'
            ? `Locks the FUSE already in your Savings for ${formatLockDuration(membership.lock.durationDays)} to hold the tier. It keeps earning while it is locked. `
            : `Deposits your ${paymentAsset} into Savings and locks it for ${formatLockDuration(membership.lock.durationDays)} to hold the tier, in one transaction. It keeps earning while it is locked. `}
        <Text
          accessibilityRole="link"
          onPress={() => openHelpLink(MEMBERSHIP_HELP_URL)}
          className="text-[15px] leading-5 text-white underline"
        >
          Learn more
        </Text>
      </Text>

      <Button
        variant="brand"
        onPress={fundingInFlight ? showFunding : affordable ? handleReview : handleTopUp}
        className="mt-8 h-14 rounded-full"
      >
        <Text className="text-base font-bold text-black">
          {fundingInFlight
            ? 'View payment progress'
            : affordable
              ? keeping
                ? 'Review'
                : 'Review upgrade'
              : 'Top up'}
        </Text>
      </Button>

      {/* Only when it changes the decision: the user has some FUSE but not
          enough, which "Top up" alone does not describe.

          `shortfallFuse > 0` is what stops the line this screen used to end on
          — "0 FUSE short — add more to Savings" — which appeared whenever the
          gap was under half a unit, told the user nothing, and pointed at a
          top-up of nothing. Affordable hides it outright; a sub-unit gap is
          rounded up to the 1 FUSE that would actually clear it. */}
      {!affordable && route === 'lock' && paymentBalanceFuse > 0 && shortfallFuse > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={handleTopUp}
          className="mt-4 transition-opacity active:opacity-60"
        >
          <Text className="text-center text-[14px] leading-5 text-white/50">
            {formatFuseShortfall(shortfallFuse)} {paymentAsset} short — top up or pick another token
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
};

/** There is nothing to buy, and saying so beats an empty offer. */
const UpgradeUnavailable = ({ message, onClose }: { message: string; onClose: () => void }) => (
  <View className="mx-auto w-full max-w-[414px]">
    <Text className="text-center text-[16px] leading-5 text-white/70">{message}</Text>
    <Button variant="brand" onPress={onClose} className="mt-6 h-14 rounded-full">
      <Text className="text-base font-bold text-black">Done</Text>
    </Button>
  </View>
);

export default UpgradeTierContent;
