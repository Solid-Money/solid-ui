import { useEffect, useState } from 'react';
import { useNavigation } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';

/**
 * Longest a screen waits for its push transition to report that it ended. A screen shown without
 * one (the first screen of a stack, a deep link, web) never gets the event.
 */
const SETTLE_FALLBACK_MS = 800;

/** The native stack's `transitionEnd` event: `closing` is true for the transition out. */
type TransitionEndEvent = { data?: { closing?: boolean } };
type TransitionEndListener = {
  addListener: (
    event: 'transitionEnd',
    callback: (event: TransitionEndEvent) => void,
  ) => () => void;
};

/**
 * Whether a screen may present something of its own: it is the focused route, and its transition
 * in has ended (or the fallback has passed). False while another screen is pushed on top, so what
 * becomes ready then waits for the user to come back.
 */
export const useScreenSettled = (): boolean => {
  const navigation = useNavigation() as unknown as TransitionEndListener;
  const isFocused = useIsFocused();
  const [hasEntered, setHasEntered] = useState(false);

  useEffect(() => {
    if (hasEntered) return;
    const unsubscribe = navigation.addListener('transitionEnd', event => {
      if (!event.data?.closing) setHasEntered(true);
    });
    const timer = setTimeout(() => setHasEntered(true), SETTLE_FALLBACK_MS);
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [navigation, hasEntered]);

  return isFocused && hasEntered;
};

export default useScreenSettled;
