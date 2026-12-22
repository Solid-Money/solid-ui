import React from 'react';
import * as Clipboard from 'expo-clipboard';

import AiApiKeyReady from '@/components/AiApi/AiApiKeyReady';
import { track } from '@/lib/analytics';
import { useAiApiRevealStore } from '@/store/useAiApiRevealStore';

import type { AiApiModel } from '@/lib/types/ai-api';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('@/components/Card/NewCardDetails/icons', () => ({
  CheckIcon: 'CheckIcon',
  CopyIcon: 'CopyIcon',
}));
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/Support/ReplayMask', () => 'ReplayMask');
jest.mock('@/components/AiApi/AiApiSetupGuide', () => 'SetupGuide');
jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => ({ uri: path }) }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: false }) }));
let mockConnected = false;
jest.mock('@/hooks/useAiApi', () => ({
  useAiApiFirstRequest: () => ({
    data: { firstRequest: mockConnected ? { model: 'free', tokens: 5, billedUsd: 0 } : null },
  }),
}));

const secret = 'sk_solid_ai_0123456789abcdefghijklmnopqrstuvwxyz';
const free: AiApiModel = {
  id: 'free',
  name: 'Free model',
  provider: null,
  logoUrl: null,
  inputUsdPerMTok: 0,
  outputUsdPerMTok: 0,
  officialInputUsdPerMTok: null,
  officialOutputUsdPerMTok: null,
};
const paid = { ...free, name: 'Paid model', id: 'paid', inputUsdPerMTok: 1 };
const screen = (models: AiApiModel[]) => (
  <AiApiKeyReady
    secret={secret}
    baseUrl="https://api.example.test"
    model="paid"
    models={models}
    onDone={jest.fn()}
    onOpenGuide={jest.fn()}
  />
);
const copy = { accessibilityLabel: 'Copy cURL request' };
let tree: ReturnType<typeof create>;
const press = (accessibilityLabel: string) =>
  tree.root
    .findAllByProps({ accessibilityLabel })
    .find((node: any) => typeof node.props.onPress === 'function')
    .props.onPress();
beforeEach(() => {
  mockConnected = false;
  jest.clearAllMocks();
  jest.mocked(Clipboard.setStringAsync).mockResolvedValue(true);
  useAiApiRevealStore.getState().reveal(secret, 'key-id', 'owner');
});
afterEach(() => {
  act(() => tree.unmount());
  useAiApiRevealStore.getState().clear();
});

it('defaults to a free request and reports only metadata after the clipboard succeeds', async () => {
  act(() => {
    tree = create(screen([paid, free]));
  });
  jest.mocked(Clipboard.setStringAsync).mockResolvedValueOnce(false);
  await act(async () => press(copy.accessibilityLabel));
  expect(track).not.toHaveBeenCalled();
  await act(async () => press('Retry copy'));
  const command = jest.mocked(Clipboard.setStringAsync).mock.calls[1][0];
  expect(command).toContain(secret);
  expect(command).toContain('"model":"free"');
  expect(command).toContain('X-Solid-Free-Only: true');
  expect(track).toHaveBeenCalledWith('ai_api_first_call_copied', {
    key_id: 'key-id',
    free: true,
    model: 'free',
  });
  expect(JSON.stringify(jest.mocked(track).mock.calls)).not.toContain(secret);
  mockConnected = true;
  act(() => tree.update(screen([paid, free])));
  expect(tree.root.findAllByProps(copy)).toHaveLength(0);
  expect(tree.root.findAllByProps({ children: 'Send your first request' })).toHaveLength(0);
});

it('restores the free-only header and analytics when switching back from a paid model', async () => {
  act(() => {
    tree = create(screen([free, paid]));
  });
  act(() => press('Use paid model'));
  await act(async () => press(copy.accessibilityLabel));
  expect(track).toHaveBeenLastCalledWith('ai_api_first_call_copied', {
    key_id: 'key-id',
    free: false,
    model: 'paid',
  });
  act(() => press('Use free model'));
  await act(async () => press(copy.accessibilityLabel));
  expect(Clipboard.setStringAsync).toHaveBeenLastCalledWith(
    expect.stringContaining('X-Solid-Free-Only: true'),
  );
  expect(track).toHaveBeenLastCalledWith('ai_api_first_call_copied', {
    key_id: 'key-id',
    free: true,
    model: 'free',
  });
});

it('requires explicit consent to a specific paid model if free options disappear', async () => {
  act(() => {
    tree = create(screen([free, paid]));
  });
  act(() => tree.update(screen([paid])));
  expect(tree.root.findAllByProps(copy)).toHaveLength(0);
  act(() => press('Use paid model'));
  await act(async () => press(copy.accessibilityLabel));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith(expect.stringContaining('"model":"paid"'));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
    expect.not.stringContaining('X-Solid-Free-Only'),
  );
  act(() => tree.update(screen([{ ...paid, id: 'another' }])));
  expect(tree.root.findAllByProps(copy)).toHaveLength(0);
});
