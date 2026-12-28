import { useCallback, useEffect, useState } from 'react';
import { Platform, Share } from 'react-native';
import Toast from 'react-native-toast-message';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';

const COPIED_MS = 2000;

/** Hand a gift's link over: the phone's share sheet, or the clipboard where there is none. */
export const useShareGift = () => {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timeout = setTimeout(() => setIsCopied(false), COPIED_MS);
    return () => clearTimeout(timeout);
  }, [isCopied]);

  /** Answers whether the link is on the clipboard; says so itself when it isn't. */
  const copy = useCallback(async (link: string): Promise<boolean> => {
    // A browser may refuse by rejecting, or by answering false.
    const isWritten = await Clipboard.setStringAsync(link).catch(() => false);
    if (!isWritten) {
      Toast.show({ type: 'error', text1: 'We couldn’t copy the link. Please try again.' });
      return false;
    }
    setIsCopied(true);
    void Haptics.selectionAsync().catch(() => undefined);
    track(TRACKING_EVENTS.GIFT_LINK_SHARED, { channel: 'copy' });
    return true;
  }, []);

  const share = useCallback(
    async (link: string) => {
      const text = 'I sent you a gift on Solid. Open it here:';
      try {
        if (Platform.OS !== 'web') {
          const result = await Share.share({ message: `${text} ${link}` });
          if (result.action === Share.sharedAction) {
            track(TRACKING_EVENTS.GIFT_LINK_SHARED, { channel: 'native' });
          }
          return;
        }
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({ text, url: link });
          track(TRACKING_EVENTS.GIFT_LINK_SHARED, { channel: 'native' });
          return;
        }
        if (await copy(link)) {
          Toast.show({ type: 'success', text1: 'Gift link copied', props: { badgeText: '' } });
        }
      } catch (error) {
        // Closing the browser's share sheet rejects: a decision, not a failure.
        if ((error as Error)?.name === 'AbortError') return;
        Toast.show({ type: 'error', text1: 'We couldn’t share the link. Please try again.' });
      }
    },
    [copy],
  );

  return { share, copy, isCopied };
};
