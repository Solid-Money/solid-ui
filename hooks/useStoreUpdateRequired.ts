import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Application from 'expo-application';

import { fetchMinimumAppVersion, isBelowMinimum, NativePlatform } from '@/lib/appVersion';

/** How often coming back to the app checks the minimum again. */
const RECHECK_AFTER_MS = 15 * 60 * 1000;

/**
 * Whether this build is older than the minimum version an admin set, checked
 * at launch and again on returning to the app (at most every
 * {@link RECHECK_AFTER_MS}). Native only; web always runs the latest bundle.
 *
 * A failed check keeps the last answer: a build already told to update stays
 * blocked while offline, and one never told isn't blocked by an outage.
 */
export const useStoreUpdateRequired = () => {
  const platform: NativePlatform | null =
    Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;
  const installed = Application.nativeApplicationVersion;
  const [minimum, setMinimum] = useState<string | null>(null);
  const lastCheckAt = useRef(0);

  const check = useCallback(async () => {
    if (!platform) return;
    lastCheckAt.current = Date.now();
    const read = await fetchMinimumAppVersion(platform);
    // A failed read changes nothing: the last answer stands.
    if (read.ok) setMinimum(read.minimum);
  }, [platform]);

  useEffect(() => {
    if (!platform) return;
    void check();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() - lastCheckAt.current >= RECHECK_AFTER_MS) {
        void check();
      }
    });
    return () => subscription.remove();
  }, [platform, check]);

  return {
    required: !!platform && isBelowMinimum(installed, minimum),
    platform,
    installed,
    minimum,
  };
};
