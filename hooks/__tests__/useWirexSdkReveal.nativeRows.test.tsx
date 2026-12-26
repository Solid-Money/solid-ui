import React, { useEffect } from 'react';

import { useWirexSdkReveal } from '@/hooks/useWirexSdkReveal.native';
import { loadWirexMobileSdk } from '@/lib/wirexMobileWallet';
import {
  resetWirexRevealSetupForTests,
  wirexRevealCredentials,
} from '@/lib/wirexRevealCredentials';

import type { CardRevealSlotBox, WirexSdkRevealGrant } from '@/lib/wirexRevealSdk.types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => ({ testUri: path }) }));
jest.mock('@/lib/wirexMobileWallet', () => ({ loadWirexMobileSdk: jest.fn() }));

type Snapshot = {
  state: string;
  fields: { field: string; outcome: string }[];
  error?: { code: string };
};

const BOX: CardRevealSlotBox = {
  width: 261,
  height: 40,
  scale: 1,
  insetLeft: 15,
  insetRight: 18,
  fontSize: 16,
  lineHeight: 17.6,
  iconSize: 15,
};

const grant: WirexSdkRevealGrant = {
  session: {
    accessToken: 'wirex-user-token',
    apiBaseUrl: 'https://api-baas.wirexapp.tech',
    chainId: '8453',
    cardId: 'card-id',
    walletAddress: '0xaB2c32046543b71c84B0C816BeE7831ADC603C89',
    actionType: 'GetCardDetails',
    messageTemplate:
      'By signing this I confirm that I am executing action GetCardDetails at {nonce}',
    sdk: { webEnvironment: 'uat', testMode: true, clientId: null },
  },
  actionToken: 'action-token-1',
  mintedAtMs: Date.now(),
  getAccessToken: async () => 'wirex-user-token',
};

const FieldView = (_props: Record<string, unknown>) => null;

const fakeSdk = (loaded: Snapshot) => {
  const listeners: ((snapshot: Snapshot) => void)[] = [];
  const session = {
    sessionId: 'session-1',
    load: jest.fn(async () => {
      listeners.forEach(listener => listener(loaded));
      return loaded;
    }),
    onSnapshot: jest.fn((listener: (snapshot: Snapshot) => void) => {
      listeners.push(listener);
      return () => listeners.splice(listeners.indexOf(listener), 1);
    }),
    destroy: jest.fn(async () => undefined),
  };
  const sdk = {
    WirexReveal: {
      configure: jest.fn(async () => undefined),
      setIdentity: jest.fn(),
      createSession: jest.fn(async () => session),
    },
    WirexRevealFieldView: FieldView,
  };
  jest.mocked(loadWirexMobileSdk).mockReturnValue(sdk as never);
  return { sdk, session };
};

const ready: Snapshot = {
  state: 'ready',
  fields: [
    { field: 'pan', outcome: 'loaded' },
    { field: 'expiry', outcome: 'loaded' },
    { field: 'cvv', outcome: 'loaded' },
  ],
};

const renderHook = async (initial: WirexSdkRevealGrant | null) => {
  let result!: ReturnType<typeof useWirexSdkReveal>;
  const Harness = ({ value }: { value: WirexSdkRevealGrant | null }) => {
    const reveal = useWirexSdkReveal(value);
    useEffect(() => {
      result = reveal;
    }, [reveal]);
    return <>{reveal.renderSlot('number', BOX)}</>;
  };
  let renderer: ReturnType<typeof create>;
  await act(async () => {
    renderer = create(<Harness value={initial} />);
  });
  mounted.push(renderer!);
  return {
    result: () => result,
    renderer: renderer!,
    rerender: (value: WirexSdkRevealGrant | null) =>
      act(async () => renderer.update(<Harness value={value} />)),
  };
};

const mounted: { unmount: () => void }[] = [];

beforeEach(() => {
  resetWirexRevealSetupForTests();
  jest.clearAllMocks();
});

afterEach(async () => {
  await act(async () => mounted.splice(0).forEach(renderer => renderer.unmount()));
});

describe('useWirexSdkReveal (native rows)', () => {
  it('is idle without a grant', async () => {
    fakeSdk(ready);
    const { result } = await renderHook(null);
    expect(result().status).toBe('idle');
  });

  it('runs one session for the three values and draws them in sealed rows', async () => {
    const { sdk, session } = fakeSdk(ready);
    const { result, renderer } = await renderHook(grant);

    expect(sdk.WirexReveal.configure).toHaveBeenCalledWith(
      expect.objectContaining({ testMode: true, chainId: '8453' }),
    );
    expect(sdk.WirexReveal.createSession).toHaveBeenCalledWith({
      cardId: 'card-id',
      fields: ['pan', 'expiry', 'cvv'],
    });
    expect(session.load).toHaveBeenCalledTimes(1);
    expect(result().status).toBe('ready');

    const row = renderer.root.findByType(FieldView);
    expect(row.props).toMatchObject({ session, field: 'pan', masked: false, themeMode: 'dark' });
    // Labels are hidden so the row fits the card's oval.
    expect(row.props.strings.fieldLabels).toEqual({ pan: '' });
  });

  it('reports the copy and nothing of the value', async () => {
    fakeSdk(ready);
    const onCopied = jest.fn();
    const Harness = () => {
      const reveal = useWirexSdkReveal(grant, { onCopied });
      return <>{reveal.renderSlot('cvv', BOX)}</>;
    };
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(<Harness />);
    });

    act(() => renderer.root.findByType(FieldView).props.onCopyResult(true));
    expect(onCopied).toHaveBeenCalledWith('cvv');
    await act(async () => renderer.unmount());
  });

  it("fails with the SDK's code when nothing loaded", async () => {
    fakeSdk({ state: 'error', fields: [], error: { code: 'unauthorized' } });
    const { result } = await renderHook(grant);

    expect(result().status).toBe('error');
    expect(result().error).toMatchObject({ code: 'WIREX_SDK_UNAUTHORIZED' });
  });

  it('fails as declined when the SDK abandons the reveal', async () => {
    fakeSdk({ state: 'idle', fields: [] });
    const { result } = await renderHook(grant);

    expect(result().status).toBe('error');
    expect(result().error).toMatchObject({ code: 'WIREX_SDK_DECLINED' });
  });

  it('fails on a binary without the native modules', async () => {
    jest.mocked(loadWirexMobileSdk).mockReturnValue(null);
    const { result } = await renderHook(grant);

    expect(result().status).toBe('error');
    expect(result().error).toMatchObject({ code: 'WIREX_SDK_NATIVE_MODULE_MISSING' });
  });

  it('destroys the session and stops answering for the grant when the card is hidden', async () => {
    const { session } = fakeSdk(ready);
    const { result, rerender } = await renderHook(grant);

    await rerender(null);

    expect(session.destroy).toHaveBeenCalledTimes(1);
    expect(result().status).toBe('idle');
    await expect(wirexRevealCredentials.getActionToken('cardData')).rejects.toMatchObject({
      code: 'declined',
    });
  });
});
