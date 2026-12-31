import { Linking, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

import { isAiWebLink, openAiWebLink } from '@/lib/aiWebLinks';

jest.mock('expo-web-browser', () => ({
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
  openBrowserAsync: jest.fn(),
}));

const LINK = 'https://app.solid.xyz/ai-api-3/account#login=token';
const platform = Platform.OS;
afterEach(() => {
  Platform.OS = platform;
  jest.restoreAllMocks();
});

it.each([
  [LINK, true],
  ['https://app.solid.xyz/ai2', true],
  ['https://app.solid.xyz/ai3', true],
  ['https://app.solid.xyz/ai3?ref=campaign#savings', true],
  ['https://app.solid.xyz/ai30', false],
  ['https://solid.xyz/ai-api-2#replace=token', true],
  ['https://app.solid.xyz/ai', false],
  ['https://app.solid.xyz/ai-api-30', false],
  ['https://app.solid.xyz.evil.test/ai2', false],
  ['solid://ai2', false],
])('%s belongs to the web: %s', (url, expected) => {
  expect(isAiWebLink(url)).toBe(expected);
});

it('hands the whole link on, naming a browser on Android', async () => {
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  Platform.OS = 'ios';
  await openAiWebLink(LINK);
  expect(openURL).toHaveBeenCalledWith(LINK);

  openURL.mockClear();
  Platform.OS = 'android';
  jest.mocked(WebBrowser.getCustomTabsSupportingBrowsersAsync).mockResolvedValue({
    defaultBrowserPackage: 'com.android.chrome',
    preferredBrowserPackage: undefined,
    browserPackages: ['com.android.chrome'],
    servicePackages: [],
  });
  await openAiWebLink(LINK);
  expect(openURL).not.toHaveBeenCalled();
  expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(LINK, {
    browserPackage: 'com.android.chrome',
    showInRecents: true,
  });
});
