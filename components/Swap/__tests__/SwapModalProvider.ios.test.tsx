import React from 'react';
import { Platform } from 'react-native';

import SwapModalProvider from '@/components/Swap/SwapModalProvider';
import { SWAP_MODAL } from '@/constants/modals';
import { RewardsTier } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('zustand/react/shallow', () => ({ useShallow: (selector: unknown) => selector }));
jest.mock('@/components/Card/CardAssets/MoveToBaseForm', () => 'MoveToBaseForm');
jest.mock('@/components/Compliance/ExchangeDisclaimer', () => 'ExchangeDisclaimer');
jest.mock('@/components/Compliance/GeoRestrictionNotice', () => 'GeoRestrictionNotice');
jest.mock('@/components/NeedHelp', () => 'NeedHelp');
jest.mock('@/components/ResponsiveModal', () => 'ResponsiveModal');
jest.mock('@/components/Swap/BuyFuseScreen', () => 'BuyFuseScreen');
jest.mock('@/components/Swap/SwapButton', () => 'SwapButton');
jest.mock('@/components/Swap/SwapPair', () => 'SwapPair');
jest.mock('@/components/Swap/SwapParams', () => 'SwapParams');
jest.mock('@/components/Swap/lifi/LifiSwapButton', () => 'LifiSwapButton');
jest.mock('@/components/Swap/lifi/LifiSwapPair', () => 'LifiSwapPair');
jest.mock('@/components/Swap/lifi/LifiSwapParams', () => 'LifiSwapParams');
jest.mock('@/components/Swap/lifi/LifiSwapStatusView', () => 'LifiSwapStatusView');
jest.mock('@/components/Swap/lifi/LifiSwapStatusWatcher', () => 'LifiSwapStatusWatcher');
jest.mock('@/hooks/swap/useLifiSwapInfo', () => ({
  LifiSwapInfoProvider: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/TransactionStatus', () => 'TransactionStatus');
jest.mock('@/components/Swap/flow/SwapFlow', () => ({
  __esModule: true,
  default: 'SwapFlow',
  SWAP_FLOW_STATES: [
    'open_form',
    'open_pay_picker',
    'open_get_picker',
    'open_review',
    'open_review',
    'open_swapped',
    'open_on_its_way',
  ],
}));
jest.mock('@/hooks/swap/useNewSwapFlow', () => ({
  useNewSwapFlow: () => mockNewFlow,
}));
jest.mock('@/hooks/useGeoCompliance', () => ({
  __esModule: true,
  default: () => ({ isSwapAvailable: mockSwapAvailable }),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/getTokenIcon', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/store/lifiSwapStore', () => ({
  useLifiSwapStore: (selector: (state: unknown) => unknown) => selector({ swaps: {} }),
}));
jest.mock('@/store/useComplianceStore', () => ({
  useComplianceStore: (selector: (state: any) => unknown) =>
    selector({ hasAcceptedDisclaimer: () => true, acceptDisclaimer: jest.fn() }),
}));
jest.mock('@/store/swapStore', () => ({
  DerivedSwapInfoProvider: ({ children }: { children: unknown }) => children,
  useIsLifiSwap: () => mockIsLifiSwap,
  useSwapState: (selector: (state: any) => unknown) =>
    selector({
      currentModal: mockCurrentModal,
      previousModal: { name: 'close', number: 0 },
      transaction: {},
      buyFuseTier: undefined,
      buyFuseUpgrade: mockBuyFuseUpgrade,
      actions: { setModal: mockSetModal, resetForm: jest.fn() },
    }),
}));

let mockCurrentModal = SWAP_MODAL.CLOSE;
let mockSwapAvailable = true;
let mockBuyFuseUpgrade: { tier: RewardsTier; depositToSavings: boolean } | undefined;
let mockIsLifiSwap = false;
let mockNewFlow = false;
const mockSetModal = jest.fn();
const originalPlatform = Platform.OS;

const render = () => {
  let root: any;
  act(() => {
    root = create(<SwapModalProvider />);
  });
  return root;
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  Platform.OS = 'ios';
  mockSwapAvailable = true;
  mockCurrentModal = SWAP_MODAL.CLOSE;
  mockBuyFuseUpgrade = undefined;
  mockIsLifiSwap = false;
  mockNewFlow = false;
  mockSetModal.mockClear();
});

afterEach(() => {
  Platform.OS = originalPlatform;
});

it('renders Buy FUSE on iOS', () => {
  mockCurrentModal = SWAP_MODAL.OPEN_BUY_FUSE;
  mockBuyFuseUpgrade = { tier: RewardsTier.ULTRA, depositToSavings: false };
  const root = render();
  expect(root.root.findAllByType('ResponsiveModal')).toHaveLength(1);
  expect(root.root.findByType('BuyFuseScreen').props.upgradeContext).toEqual(mockBuyFuseUpgrade);
  act(() => root.unmount());
});

it('renders the regular Swap modal on iOS', () => {
  mockCurrentModal = SWAP_MODAL.OPEN_FORM;
  const root = render();
  expect(root.root.findAllByType('ResponsiveModal')).toHaveLength(1);
  expect(root.root.findAllByType('SwapPair')).toHaveLength(1);
  act(() => root.unmount());
});

it('shows the restriction notice when Buy FUSE is unavailable in the current country', () => {
  mockCurrentModal = SWAP_MODAL.OPEN_BUY_FUSE;
  mockSwapAvailable = false;
  const root = render();
  expect(root.root.findAllByType('GeoRestrictionNotice')).toHaveLength(1);
  expect(root.root.findAllByType('BuyFuseScreen')).toHaveLength(0);
  act(() => root.unmount());
});

it('renders the LI.FI form when the pair leaves Fuse', () => {
  mockCurrentModal = SWAP_MODAL.OPEN_FORM;
  mockIsLifiSwap = true;
  const root = render();
  expect(root.root.findAllByType('LifiSwapPair')).toHaveLength(1);
  expect(root.root.findAllByType('SwapPair')).toHaveLength(0);
  act(() => root.unmount());
});

it('opens the focused move drawer and prevents dismissal while confirming', () => {
  mockCurrentModal = SWAP_MODAL.OPEN_MOVE_TO_BASE;
  mockNewFlow = true;
  const root = render();
  const modal = () => root.root.findByType('ResponsiveModal').props;
  expect(modal().mobilePresentation).toBe('drawer');
  expect(modal().fillViewportHeight).toBe(true);
  expect(modal().disableScroll).toBe(true);
  expect(root.root.findAllByType('SwapFlow')).toHaveLength(0);
  const form = root.root.findByType('MoveToBaseForm');
  act(() => form.props.onConfirmingChange(true));
  act(() => modal().onOpenChange(false));
  expect(mockSetModal).not.toHaveBeenCalled();
  act(() => form.props.onConfirmingChange(false));
  act(() => modal().onOpenChange(false));
  expect(mockSetModal).toHaveBeenCalledWith(SWAP_MODAL.CLOSE);
  act(() => root.unmount());
});

it('renders the cross-chain status screen after a bridging swap', () => {
  mockCurrentModal = SWAP_MODAL.OPEN_LIFI_STATUS;
  const root = render();
  expect(root.root.findAllByType('LifiSwapStatusView')).toHaveLength(1);
  act(() => root.unmount());
});

/** Mounted beside the modal, not inside it, so it keeps polling after the modal closes. */
it('keeps the cross-chain status watcher mounted while the modal is closed', () => {
  mockCurrentModal = SWAP_MODAL.CLOSE;
  const root = render();
  expect(root.root.findAllByType('LifiSwapStatusWatcher')).toHaveLength(1);
  act(() => root.unmount());
});

it('keeps the form a swap opened with until the modal closes', () => {
  mockCurrentModal = SWAP_MODAL.OPEN_FORM;
  const root = render();
  expect(root.root.findAllByType('SwapPair')).toHaveLength(1);

  // The whitelist answers while the swap is open: the old form stays.
  mockNewFlow = true;
  act(() => root.update(<SwapModalProvider />));
  expect(root.root.findAllByType('SwapPair')).toHaveLength(1);
  expect(root.root.findAllByType('SwapFlow')).toHaveLength(0);

  // Closed and opened again: the new flow.
  mockCurrentModal = SWAP_MODAL.CLOSE;
  act(() => root.update(<SwapModalProvider />));
  mockCurrentModal = SWAP_MODAL.OPEN_FORM;
  act(() => root.update(<SwapModalProvider />));
  expect(root.root.findAllByType('SwapFlow')).toHaveLength(1);
  expect(root.root.findAllByType('SwapPair')).toHaveLength(0);
  act(() => root.unmount());
});

describe('with the new swap flow', () => {
  beforeEach(() => {
    mockNewFlow = true;
  });

  it('draws the form as the new flow, for a Fuse pair and a LI.FI one alike', () => {
    mockCurrentModal = SWAP_MODAL.OPEN_FORM;
    for (const lifi of [false, true]) {
      mockIsLifiSwap = lifi;
      const root = render();
      expect(root.root.findAllByType('SwapFlow')).toHaveLength(1);
      expect(root.root.findAllByType('SwapPair')).toHaveLength(0);
      expect(root.root.findAllByType('LifiSwapPair')).toHaveLength(0);
      act(() => root.unmount());
    }
  });

  it('titles a picker and takes its back button to the form', () => {
    mockCurrentModal = SWAP_MODAL.OPEN_GET_PICKER;
    const root = render();
    const modal = root.root.findByType('ResponsiveModal');
    expect(modal.props.title).toBe('You get');
    expect(modal.props.showBackButton).toBe(true);
    expect(modal.props.showCloseButton).toBe(false);
    act(() => modal.props.onBackPress());
    expect(mockSetModal).toHaveBeenCalledWith(SWAP_MODAL.OPEN_FORM);
    mockSetModal.mockClear();
    act(() => modal.props.onOpenChange(false));
    expect(mockSetModal).toHaveBeenCalledWith(SWAP_MODAL.OPEN_FORM);
    act(() => root.unmount());
  });

  it('keeps the popup mounted across the form and both pickers', () => {
    mockCurrentModal = SWAP_MODAL.OPEN_FORM;
    const root = render();
    const layout = () => {
      const {
        compactControls,
        containerClassName,
        fillViewportHeight,
        shouldAnimate,
        titleTextClassName,
        wideScreenHeight,
      } = root.root.findByType('ResponsiveModal').props;
      return {
        compactControls,
        containerClassName,
        fillViewportHeight,
        shouldAnimate,
        titleTextClassName,
        wideScreenHeight,
      };
    };
    const formLayout = layout();
    const formKey = root.root.findByType('ResponsiveModal').props.contentKey;
    expect(formLayout).toMatchObject({
      compactControls: true,
      fillViewportHeight: true,
      shouldAnimate: false,
    });
    expect(formLayout.wideScreenHeight).toBeGreaterThan(0);

    for (const step of [
      SWAP_MODAL.OPEN_PAY_PICKER,
      SWAP_MODAL.OPEN_GET_PICKER,
      SWAP_MODAL.OPEN_REVIEW,
    ]) {
      mockCurrentModal = step;
      act(() => root.update(<SwapModalProvider />));
      expect(layout()).toEqual(formLayout);
      expect(root.root.findByType('ResponsiveModal').props.contentKey).toBe(formKey);
      expect(root.root.findByType('SwapFlow').props.name).toBe(step.name);
    }

    act(() => root.unmount());
  });

  it('leaves Buy FUSE on its own screen', () => {
    mockCurrentModal = SWAP_MODAL.OPEN_BUY_FUSE;
    const root = render();
    expect(root.root.findAllByType('BuyFuseScreen')).toHaveLength(1);
    expect(root.root.findAllByType('SwapFlow')).toHaveLength(0);
    act(() => root.unmount());
  });
});
