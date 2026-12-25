import React from 'react';

import { DeviceCheckHost } from '@/components/DeviceCheckHost.native';
import { requestDeviceCheckToken, resetDeviceCheckForTests } from '@/lib/deviceCheckFallback';
import { useStoreUpdateGateStore } from '@/store/useStoreUpdateGateStore';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('react-native-webview', () => ({ WebView: 'WebView' }));
jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_BASE_URL: 'https://app.solid.xyz' }));
jest.mock('@/lib/telemetry/reportError', () => ({ reportError: jest.fn() }));
// The real module loads wagmi, which jest can't parse.
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

type Node = {
  props: Record<string, any>;
  findAll: (predicate: (node: Node) => boolean) => Node[];
};
type Renderer = {
  root: Node & { findByType: (type: string) => Node };
  toJSON: () => unknown;
  unmount: () => void;
};

const webView = (renderer: Renderer) => renderer.root.findByType('WebView');
const texts = (renderer: Renderer) =>
  renderer.root
    .findAll(node => typeof node.props.children === 'string')
    .map(node => node.props.children as string);

const post = (renderer: Renderer, value: object) =>
  act(() => {
    webView(renderer).props.onMessage({ nativeEvent: { data: JSON.stringify(value) } });
  });

describe('DeviceCheckHost (iOS and Android)', () => {
  let renderer: Renderer;

  beforeEach(() => {
    resetDeviceCheckForTests();
    useStoreUpdateGateStore.setState({ blocking: false });
    act(() => {
      renderer = create(<DeviceCheckHost />);
    });
  });

  // Unmounting ends any check still open, and with it its timeout.
  afterEach(() => {
    act(() => renderer.unmount());
  });

  it('shows nothing until a check is needed', () => {
    expect(renderer.toJSON()).toBeNull();
  });

  it('opens the device-check page, and closes once it gives a token', async () => {
    let token!: Promise<string | null>;
    await act(async () => {
      token = requestDeviceCheckToken();
    });

    expect(webView(renderer).props.source).toEqual({
      uri: 'https://app.solid.xyz/device-check',
    });
    expect(texts(renderer)).toContain('Checking your device');

    await post(renderer, { type: 'token', token: 'turnstile-token' });
    await expect(token).resolves.toBe('turnstile-token');
    expect(renderer.toJSON()).toBeNull();
  });

  it('asks the person to tick the box when Cloudflare wants it', async () => {
    await act(async () => {
      requestDeviceCheckToken();
    });
    await post(renderer, { type: 'interactive' });

    expect(texts(renderer)).toContain('Tick the box below to continue.');
  });

  it('lets the person close the check', async () => {
    let token!: Promise<string | null>;
    await act(async () => {
      token = requestDeviceCheckToken();
    });
    const cancel = renderer.root.findAll(
      node => typeof node.props.onPress === 'function' && node.props.variant === 'ghost',
    )[0];
    await act(async () => {
      cancel.props.onPress();
    });

    await expect(token).resolves.toBeNull();
    expect(renderer.toJSON()).toBeNull();
  });

  it('keeps the top frame on the web app, and lets Cloudflare’s iframe load', async () => {
    await act(async () => {
      requestDeviceCheckToken();
    });
    const allow = webView(renderer).props.onShouldStartLoadWithRequest as (
      request: object,
    ) => boolean;

    expect(allow({ url: 'https://app.solid.xyz/device-check', isTopFrame: true })).toBe(true);
    expect(allow({ url: 'about:blank', isTopFrame: true })).toBe(true);
    expect(
      allow({ url: 'https://challenges.cloudflare.com/cdn-cgi/challenge', isTopFrame: false }),
    ).toBe(true);
    expect(allow({ url: 'https://evil.example/phish', isTopFrame: true })).toBe(false);
    expect(allow({ url: 'https://app.solid.xyz.evil.example/', isTopFrame: true })).toBe(false);
  });

  it('ends an open check with no token, and shows none, while the update gate is up', async () => {
    let token!: Promise<string | null>;
    await act(async () => {
      token = requestDeviceCheckToken();
    });
    expect(texts(renderer)).toContain('Checking your device');

    await act(async () => {
      useStoreUpdateGateStore.setState({ blocking: true });
    });

    await expect(token).resolves.toBeNull();
    expect(renderer.toJSON()).toBeNull();
  });

  it('takes checks again once the update gate is gone', async () => {
    await act(async () => {
      useStoreUpdateGateStore.setState({ blocking: true });
    });
    await act(async () => {
      useStoreUpdateGateStore.setState({ blocking: false });
    });
    await act(async () => {
      requestDeviceCheckToken();
    });

    expect(texts(renderer)).toContain('Checking your device');
  });

  it('gives no token when the page fails to load', async () => {
    let token!: Promise<string | null>;
    await act(async () => {
      token = requestDeviceCheckToken();
    });
    await act(async () => {
      webView(renderer).props.onHttpError({ nativeEvent: { statusCode: 404 } });
    });

    await expect(token).resolves.toBeNull();
  });
});
