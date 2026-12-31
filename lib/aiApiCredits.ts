import { Platform } from 'react-native';

/**
 * Buying AI API credits by card, which happens on Stripe's own page.
 *
 * Web only. Credits are digital goods, which the App Store and Google Play
 * don't let an app sell by card outside a few regions and programs.
 */
export const CAN_BUY_AI_API_CREDITS = Platform.OS === 'web';
