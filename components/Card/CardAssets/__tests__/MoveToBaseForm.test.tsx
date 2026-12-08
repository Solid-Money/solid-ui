import { ScrollView, TextInput } from 'react-native';

import MoveToBaseForm from '@/components/Card/CardAssets/MoveToBaseForm';
import { SwapField } from '@/lib/types/swap-field';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

const MAX_AMOUNT = '0.028898981359730818';
let mockTypedValue = '';
const mockTypeInput = jest.fn((_field: string, value: string) => {
  mockTypedValue = value;
});

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 34 }),
}));
jest.mock('@/components/Card/NewCardDetails/SpendMode/SheetIconButton', () => ({
  __esModule: true,
  default: 'SheetIconButton',
  MODAL_CONTROL_SIZE: 50,
}));
jest.mock('@/components/Swap/lifi/LifiSwapButton', () => 'LifiSwapButton');
jest.mock('@/components/ui/dialog', () => ({
  DialogHeader: 'DialogHeader',
  DialogTitle: 'DialogTitle',
}));
jest.mock('@/components/ui/dialog-entrance', () => ({ useDialogEntranceComplete: () => false }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/hooks/swap/useLifiSwapInfo', () => {
  const { parseUnits } = jest.requireActual<typeof import('viem')>('viem');
  return {
    useLifiSwapInfo: () => ({
      fromAsset: { decimals: 18 },
      fromBalance: parseUnits(MAX_AMOUNT, 18),
      fromAmount: mockTypedValue ? parseUnits(mockTypedValue, 18) : undefined,
    }),
  };
});
jest.mock('@/lib/utils', () => ({ cn: (...classes: string[]) => classes.join(' ') }));
jest.mock('@/store/swapStore', () => ({
  useSwapState: (select: (state: unknown) => unknown) =>
    select({ typedValue: mockTypedValue, actions: { typeInput: mockTypeInput } }),
}));

test('keeps the button outside the scroll view and shows Max without changing its precision', () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const props = { isConfirming: false, onConfirmingChange: jest.fn(), onClose: jest.fn() };
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(<MoveToBaseForm {...props} />);
  });

  expect(tree.root.findByType(ScrollView).findAllByType('LifiSwapButton')).toHaveLength(0);
  expect(tree.root.findAllByType('LifiSwapButton')).toHaveLength(1);

  const max = tree.root.findAllByProps({ accessibilityLabel: 'Use maximum ETH balance' })[0];
  act(() => {
    max.props.onPress();
    tree.update(<MoveToBaseForm {...props} />);
  });
  expect(mockTypeInput).toHaveBeenCalledWith(SwapField.INPUT, MAX_AMOUNT);
  const input = () => tree.root.findByType(TextInput).props;
  expect(input().value).toBe('≈0.0289');

  act(() => input().onFocus());
  expect(input().value).toBe(MAX_AMOUNT);
  act(() => input().onBlur());
  expect(input().value).toBe('≈0.0289');
  expect(mockTypeInput).toHaveBeenCalledTimes(1);

  act(() => tree.unmount());
});
