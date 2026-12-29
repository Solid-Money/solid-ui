import React, { useEffect } from 'react';
import { createCardReveal } from '@wirexapp/card-reveal-web';

import { useWirexSdkReveal } from '@/hooks/useWirexSdkReveal.web';
import {
  type CardRevealSlot,
  type CardRevealSlotBox,
  WIREX_SDK_REVEAL_TIMEOUT_MS,
  type WirexSdkRevealGrant,
} from '@/lib/wirexRevealSdk.types';

import type { PciRevealElementConfig, PciSdkConfig } from '@wirexapp/card-reveal-web';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

// The package ships `import`-only exports, which jest's resolver cannot follow.
jest.mock('@wirexapp/card-reveal-web', () => ({ createCardReveal: jest.fn() }), {
  virtual: true,
});

const SLOTS: CardRevealSlot[] = ['number', 'expiry', 'cvv'];

const BOX: CardRevealSlotBox = {
  width: 261,
  height: 40,
  scale: 1,
  insetLeft: 15,
  insetRight: 18,
  fontSize: 16,
  lineHeight: 17.6,
  iconSize: 15.0251,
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
    sdk: { webEnvironment: 'uat', testMode: true, clientId: 'client-id' },
  },
  actionToken: 'action-token-1',
  mintedAtMs: Date.now(),
  getAccessToken: async () => 'wirex-user-token',
};

interface Frame {
  sdk: PciSdkConfig;
  config: PciRevealElementConfig;
  mount: jest.Mock;
  destroy: jest.Mock;
}

let frames: Frame[];

const frameFor = (field: string) => {
  const frame = frames.find(candidate => candidate.config.fields?.[0] === field);
  if (!frame) throw new Error(`no frame for ${field}`);
  return frame;
};

const setFrames = (mount: () => Promise<void> = async () => undefined) => {
  frames = [];
  jest.mocked(createCardReveal).mockImplementation((sdk, config) => {
    const frame = { sdk, config, mount: jest.fn(mount), destroy: jest.fn() };
    frames.push(frame);
    return frame as never;
  });
};

const renderHook = async (initial: WirexSdkRevealGrant | null, onCopied = jest.fn()) => {
  let result!: ReturnType<typeof useWirexSdkReveal>;
  const Harness = ({
    value,
    box = BOX,
  }: {
    value: WirexSdkRevealGrant | null;
    box?: CardRevealSlotBox;
  }) => {
    const reveal = useWirexSdkReveal(value, { onCopied });
    useEffect(() => {
      result = reveal;
    }, [reveal]);
    return <>{SLOTS.map(slot => reveal.renderSlot(slot, box))}</>;
  };
  let renderer: ReturnType<typeof create>;
  await act(async () => {
    // A stand-in for the container element the frame mounts into.
    renderer = create(<Harness value={initial} />, { createNodeMock: () => ({}) });
  });
  return {
    result: () => result,
    renderer: renderer!,
    rerender: (value: WirexSdkRevealGrant | null, box?: CardRevealSlotBox) =>
      act(async () => renderer.update(<Harness value={value} box={box} />)),
  };
};

const report = (
  field: string,
  state: { status: 'loading' | 'ready' | 'error'; errorMessage?: string },
) => act(() => frameFor(field).config.onStateChange?.(state));

beforeEach(() => {
  jest.useFakeTimers();
  setFrames();
});

afterEach(() => {
  jest.useRealTimers();
});

describe('useWirexSdkReveal (web frames)', () => {
  it('mounts one frame per value, sharing the action token', async () => {
    const { renderer } = await renderHook(grant);

    expect(frames.map(frame => frame.config.fields)).toEqual([['number'], ['expiry'], ['cvv']]);
    for (const frame of frames) {
      expect(frame.sdk).toEqual({ environment: 'uat', clientId: 'client-id' });
      expect(frame.config).toMatchObject({
        cardId: 'card-id',
        actionToken: 'action-token-1',
        showLabels: false,
        copy: 'button',
        // The card's chain, as the direct read sends it.
        auth: { userWallet: grant.session.walletAddress, chainId: '8453' },
      });
      expect(frame.mount).toHaveBeenCalledTimes(1);
    }
    expect(frameFor('cvv').config).toMatchObject({ fetchDetails: false, fetchCvv: true });
    expect(frameFor('number').config).toMatchObject({ fetchDetails: true, fetchCvv: false });
    await act(async () => renderer.unmount());
  });

  it('scales the frames it has when the card resizes, without fetching again', async () => {
    const { renderer, rerender } = await renderHook(grant);
    const containers = () =>
      renderer.root.findAll((node: { type: unknown }) => node.type === 'div');
    expect(containers().map((node: { props: { style: object } }) => node.props.style)).toEqual(
      SLOTS.map(() => ({ width: '100%' })),
    );

    await rerender(grant, { ...BOX, width: 326.25, fontSize: 20, lineHeight: 22 });

    // Still the first three frames, drawn at the first size.
    expect(frames).toHaveLength(3);
    expect(frames.every(frame => frame.destroy.mock.calls.length === 0)).toBe(true);
    expect(frameFor('number').config.appearance?.variables?.fontSizeBase).toBe('16px');
    for (const node of containers()) {
      expect(node.props.style).toEqual({
        width: '80%',
        transform: 'scale(1.25)',
        transformOrigin: 'left center',
      });
    }

    // A new reveal draws its frames at the card's size then.
    await rerender({ ...grant, actionToken: 'action-token-2' }, { ...BOX, fontSize: 20 });
    expect(frames).toHaveLength(6);
    expect(frames[5].config.appearance?.variables?.fontSizeBase).toBe('20px');
    expect(
      containers().every(
        (node: { props: { style: object } }) => !('transform' in node.props.style),
      ),
    ).toBe(true);
    await act(async () => renderer.unmount());
  });

  it('sends only lengths the frames accept', async () => {
    const { renderer } = await renderHook(grant);
    const variables = frameFor('number').config.appearance?.variables ?? {};

    for (const key of [
      'fontSizeBase',
      'lineHeightBase',
      'spacingUnit',
      'copyIconSize',
      'wordSpacing',
    ] as const) {
      expect(variables[key]).toMatch(/^\d+(\.\d+)?(px|rem|em)$/);
      expect(variables[key]!.length).toBeLessThanOrEqual(12);
    }
    await act(async () => renderer.unmount());
  });

  it('is ready once every frame settled with at least one value', async () => {
    const { result, renderer } = await renderHook(grant);
    expect(result().status).toBe('loading');

    await report('number', { status: 'ready' });
    await report('expiry', { status: 'ready' });
    expect(result().status).toBe('loading');
    // A partial reveal still flips: the frame draws "Unavailable" for the CVV.
    await report('cvv', { status: 'error', errorMessage: 'Failed to load card details' });
    expect(result().status).toBe('ready');
    await act(async () => renderer.unmount());
  });

  it('fails when no frame could load a value', async () => {
    const { result, renderer } = await renderHook(grant);

    for (const field of ['number', 'expiry', 'cvv']) {
      await report(field, { status: 'error', errorMessage: 'Failed to load card details' });
    }

    expect(result().status).toBe('error');
    expect(result().error).toMatchObject({ name: 'WirexRevealSdkError' });
    await act(async () => renderer.unmount());
  });

  it('fails when the frames cannot load on this origin', async () => {
    setFrames(async () => {
      throw new Error('frame refused');
    });
    const { result, renderer } = await renderHook(grant);

    expect(result().status).toBe('error');
    expect(result().error).toMatchObject({ code: 'WIREX_SDK_MOUNT_FAILED' });
    await act(async () => renderer.unmount());
  });

  it('gives up on frames that never report', async () => {
    const { result, renderer } = await renderHook(grant);
    await report('number', { status: 'ready' });

    await act(async () => jest.advanceTimersByTime(WIREX_SDK_REVEAL_TIMEOUT_MS));

    // The number loaded, so the card still flips.
    expect(result().status).toBe('ready');
    await act(async () => renderer.unmount());
  });

  it('reports a timeout when nothing reported at all', async () => {
    const { result, renderer } = await renderHook(grant);

    await act(async () => jest.advanceTimersByTime(WIREX_SDK_REVEAL_TIMEOUT_MS));

    expect(result().status).toBe('error');
    expect(result().error).toMatchObject({ code: 'WIREX_SDK_TIMEOUT' });
    await act(async () => renderer.unmount());
  });

  it('reports which value was copied', async () => {
    const onCopied = jest.fn();
    const { renderer } = await renderHook(grant, onCopied);

    act(() => frameFor('expiry').config.onCopied?.({ field: 'expiry' }));

    expect(onCopied).toHaveBeenCalledWith('expiry');
    await act(async () => renderer.unmount());
  });

  it('destroys every frame when the card is hidden', async () => {
    const { result, rerender, renderer } = await renderHook(grant);
    await report('number', { status: 'ready' });

    await rerender(null);

    expect(frames.every(frame => frame.destroy.mock.calls.length === 1)).toBe(true);
    expect(result().status).toBe('idle');
    await act(async () => renderer.unmount());
  });
});
