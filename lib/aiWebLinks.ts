import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

/** The AI API pages, which only the web has: the app stores don't let an app sell this by card. */
const AI_WEB_PAGE =
  /^https:\/\/(www\.)?(app\.)?solid\.xyz\/(ai2|ai3|ai-key|ai-api-2|ai-api-3)([/?#]|$)/i;

export const isAiWebLink = (url: string): boolean => AI_WEB_PAGE.test(url);

/**
 * Hand an AI API link that opened the app on to the browser. Without it, an
 * emailed log-in link tapped on a phone with the Solid app ends on the app's
 * first screen, its token gone.
 *
 * On iOS the system opens an app's own links in Safari when the app asks for
 * them. Android would send them straight back here, so a browser is named.
 */
export const openAiWebLink = async (url: string): Promise<void> => {
  try {
    if (Platform.OS !== 'android') {
      await Linking.openURL(url);
      return;
    }
    const { preferredBrowserPackage, defaultBrowserPackage, browserPackages } =
      await WebBrowser.getCustomTabsSupportingBrowsersAsync();
    const browserPackage =
      preferredBrowserPackage ?? defaultBrowserPackage ?? browserPackages[0] ?? undefined;
    await WebBrowser.openBrowserAsync(url, { browserPackage, showInRecents: true });
  } catch (error) {
    console.warn('[aiWebLinks] could not open the browser', error);
  }
};
