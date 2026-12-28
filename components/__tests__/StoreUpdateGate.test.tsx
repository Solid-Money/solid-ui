import React from 'react';
import { Linking } from 'react-native';

import StoreUpdateGate from '@/components/StoreUpdateGate';
import { APP_STORE_URL, PLAY_STORE_URL } from '@/constants/appStores';
import { useStoreUpdateGateStore } from '@/store/useStoreUpdateGateStore';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

const mockGate = { required: true, platform: 'ios' as 'ios' | 'android' | null };
jest.mock('@/hooks/useStoreUpdateRequired', () => ({
  useStoreUpdateRequired: () => mockGate,
}));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
// The real module loads wagmi, which jest can't parse.
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

type Node = {
  props: Record<string, any>;
  findAll: (predicate: (node: Node) => boolean) => Node[];
};
type Renderer = { root: Node; toJSON: () => unknown; unmount: () => void };

const texts = (renderer: Renderer) =>
  renderer.root
    .findAll(node => typeof node.props.children === 'string')
    .map(node => node.props.children as string);
const pressUpdate = (renderer: Renderer) =>
  act(async () => {
    renderer.root
      .findAll(
        node => typeof node.props.onPress === 'function' && node.props.variant === 'brand',
      )[0]
      .props.onPress();
  });
const failedText = (store: string) =>
  `Couldn't open ${store}. Try again, or open it yourself and search for Solid.`;

describe('StoreUpdateGate', () => {
  let renderer: Renderer;
  let openURL: jest.SpyInstance;

  const mount = () =>
    act(() => {
      renderer = create(<StoreUpdateGate />);
    });

  beforeEach(() => {
    mockGate.required = true;
    mockGate.platform = 'ios';
    useStoreUpdateGateStore.setState({ blocking: false });
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  });

  afterEach(() => {
    act(() => renderer.unmount());
    openURL.mockRestore();
  });

  it('shows nothing and blocks nothing when this build is supported', () => {
    mockGate.required = false;
    mount();

    expect(renderer.toJSON()).toBeNull();
    expect(useStoreUpdateGateStore.getState().blocking).toBe(false);
  });

  it('says it is up while it covers the app, and stops saying so once gone', () => {
    mount();
    expect(useStoreUpdateGateStore.getState().blocking).toBe(true);

    act(() => renderer.unmount());
    expect(useStoreUpdateGateStore.getState().blocking).toBe(false);
    mount();
  });

  it('opens the store for this platform', async () => {
    mockGate.platform = 'android';
    mount();
    await pressUpdate(renderer);

    expect(openURL).toHaveBeenCalledWith(PLAY_STORE_URL);
    expect(texts(renderer)).not.toContain(failedText('Google Play'));
  });

  it('stays up and says so when the store does not open, and Update can be pressed again', async () => {
    openURL.mockRejectedValueOnce(new Error('No app can open this link'));
    mount();
    await pressUpdate(renderer);

    expect(openURL).toHaveBeenCalledWith(APP_STORE_URL);
    expect(texts(renderer)).toContain(failedText('the App Store'));
    expect(texts(renderer)).toContain('Update Solid to continue');

    await pressUpdate(renderer);
    expect(openURL).toHaveBeenCalledTimes(2);
    expect(texts(renderer)).not.toContain(failedText('the App Store'));
  });
});
