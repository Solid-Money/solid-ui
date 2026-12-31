import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

import { path } from '@/constants/path';
import { resolveCardCountry } from '@/lib/cardCountryGate';

/**
 * Activation and country selection live in different tabs. Replacing the route
 * leaves activation mounted, so each visit needs its own check and cleanup.
 */
export function useCountryCheck({ skip = false } = {}) {
  const router = useRouter();
  const [supported, setSupported] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (skip) return;

      let cancelled = false;
      const check = async () => {
        const result = await resolveCardCountry('card_activate');
        if (cancelled) return;

        if (result === 'supported') {
          setSupported(true);
        } else {
          // Keep the steps hidden while the country selector opens.
          router.replace(path.CARD_COUNTRY_SELECTION);
        }
      };

      void check();
      return () => {
        cancelled = true;
        setSupported(false);
      };
    }, [router, skip]),
  );

  return { checkingCountry: !skip && !supported };
}
