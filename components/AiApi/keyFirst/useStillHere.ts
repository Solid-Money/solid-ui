import { useEffect, useRef } from 'react';
import { useIsFocused } from 'expo-router';

/**
 * Whether this page is still the one being looked at, for work that ends after
 * a wait and would move someone who has left. Leaving either covers the page or
 * removes it, and only the first changes its focus.
 */
export const useStillHere = () => {
  const focused = useIsFocused();
  const here = useRef(focused);
  useEffect(() => {
    here.current = focused;
    return () => {
      here.current = false;
    };
  }, [focused]);
  return here;
};
