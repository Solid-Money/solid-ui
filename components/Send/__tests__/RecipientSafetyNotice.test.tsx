import React from 'react';

import RecipientSafetyNotice from '@/components/Send/RecipientSafetyNotice';
import { RecipientSafetyState } from '@/hooks/useRecipientSafety';
import { DEFAULT_ADDRESS_POISONING_APP_CONFIG } from '@/lib/addressPoisoning';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('lucide-react-native', () => ({ Check: 'Check', ShieldAlert: 'ShieldAlert' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/AddressIdenticon', () => 'AddressIdenticon');
jest.mock('@/components/WarningNotice', () => 'WarningNotice');
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

/**
 * The box a user ticks before Send unlocks: one control a screen reader can
 * name, read and toggle, whichever warning it sits under.
 */

const ADDRESS = `0x123${'b'.repeat(33)}5678`;
const IMITATED = `0x123${'a'.repeat(33)}5678`;
const LABEL = 'I’ve checked every character and this is the right address';

const safety = (overrides: Partial<RecipientSafetyState>): RecipientSafetyState => ({
  isKnown: false,
  imitates: null,
  showLookalikeWarning: false,
  requiresConfirmation: true,
  showNewRecipientNote: false,
  isLoading: false,
  isChecking: false,
  isUnchecked: false,
  canSaveContact: false,
  retry: jest.fn(),
  isRetrying: false,
  ...overrides,
});

const render = (state: RecipientSafetyState, confirmed = false) => {
  const onConfirmedChange = jest.fn();
  let root: any;
  act(() => {
    root = create(
      <RecipientSafetyNotice
        address={ADDRESS}
        safety={state}
        config={DEFAULT_ADDRESS_POISONING_APP_CONFIG}
        confirmed={confirmed}
        onConfirmedChange={onConfirmedChange}
        flow="send"
      />,
    );
  });
  const pressable = (node: any) => typeof node.props.onPress === 'function';
  const checkboxes = root.root.findAll(
    (node: any) => pressable(node) && node.props.accessibilityRole === 'checkbox',
  );
  const otherPressables = root.root.findAll(
    (node: any) =>
      pressable(node) &&
      node.props.accessibilityRole !== 'checkbox' &&
      node.props.accessibilityRole !== 'button',
  );
  return { root, checkboxes, otherPressables, onConfirmedChange };
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
});

describe.each([
  ['the lookalike warning', safety({ imitates: IMITATED, showLookalikeWarning: true })],
  ['the could-not-check warning', safety({ isUnchecked: true })],
])('the confirmation under %s', (_, state) => {
  it('is one named checkbox with its state, and nothing else to press', () => {
    const { root, checkboxes, otherPressables } = render(state);
    expect(checkboxes).toHaveLength(1);
    expect(checkboxes[0].props.accessibilityLabel).toBe(LABEL);
    expect(checkboxes[0].props.accessibilityState).toEqual({ checked: false });
    expect(otherPressables).toHaveLength(0);
    act(() => root.unmount());
  });

  it('toggles from either the box or its words, and shows when it is ticked', () => {
    const { root, checkboxes, onConfirmedChange } = render(state);
    act(() => checkboxes[0].props.onPress());
    expect(onConfirmedChange).toHaveBeenCalledWith(true);
    act(() => root.unmount());

    const ticked = render(state, true);
    expect(ticked.checkboxes[0].props.accessibilityState).toEqual({ checked: true });
    act(() => ticked.checkboxes[0].props.onPress());
    expect(ticked.onConfirmedChange).toHaveBeenCalledWith(false);
    act(() => ticked.root.unmount());
  });
});
