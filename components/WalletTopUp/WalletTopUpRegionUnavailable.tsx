import { useEffect, useRef, useState } from 'react';

import {
  RegionGlowHero,
  RegionUnavailableGeo,
  RegionUnavailableView,
} from '@/components/RegionUnavailable';
import WalletTopUpIcon from '@/components/WalletTopUp/WalletTopUpIcon';
import { useWalletTopUpNavigation } from '@/components/WalletTopUp/WalletTopUpNavigation';
import { COUNTRIES } from '@/constants/countries';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { getWalletTopUpRegionTitle } from '@/lib/walletTopUp';
import { useWalletTopUpStore } from '@/store/useWalletTopUpStore';

/** The wallet's mark at the size of the USD hero's flag (97pt on the 419pt frame). */
const HERO_ICON_SIZE = 97;

/**
 * "No Apple Pay top-ups in your region yet": what the top-up row opens for a
 * user the backend refused because Wirex does not serve the country it verified
 * them in. The same screen the card and the USD account show, so it names what
 * still works, hands the user back to the app, and records the lead under
 * `wallet_topup` for the day Wirex opens there.
 *
 * `onBack` is the host's: back to the screen the row was on.
 */
export const WalletTopUpRegionUnavailable = ({ onBack }: { onBack: () => void }) => {
  const navigate = useWalletTopUpNavigation();
  // Read once, as the row's tap left them: closing resets the store while this
  // screen may still be on its way out, and it must not change under the user.
  const [{ method, source, geo }] = useState(() => {
    const state = useWalletTopUpStore.getState();
    const countryCode = state.regionCountry;
    const regionGeo: RegionUnavailableGeo | null = countryCode
      ? {
          countryCode,
          countryName: COUNTRIES.find(country => country.code === countryCode)?.name,
          // The residence Wirex verified at KYC, or the one on the user's profile.
          detectionSource: 'kyc',
        }
      : null;
    return { method: state.method, source: state.source, geo: regionGeo };
  });

  // Only the row's tap opens this step, and it sets the country first; a step
  // reached any other way has nothing to say, so it goes back to the row.
  const leftRef = useRef(false);
  useEffect(() => {
    if (geo || leftRef.current) return;
    leftRef.current = true;
    onBack();
  }, [geo, onBack]);

  if (!geo) return null;

  return (
    <RegionUnavailableView
      product="wallet_topup"
      title={getWalletTopUpRegionTitle(method)}
      hero={
        <RegionGlowHero>
          <WalletTopUpIcon method={method} size={HERO_ICON_SIZE} />
        </RegionGlowHero>
      }
      geo={geo}
      source={`wallet_topup_${source}`}
      onBack={onBack}
      onContinue={() => navigate(DEPOSIT_MODAL.CLOSE)}
      // The dialog already sits inside the overlay's 8pt inset, so the screen
      // only needs the remaining 7pt to hit y=59 on the Figma frame.
      topOffset={7}
    />
  );
};

export default WalletTopUpRegionUnavailable;
