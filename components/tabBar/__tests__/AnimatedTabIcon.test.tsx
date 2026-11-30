import React from 'react';
import { Platform } from 'react-native';

import { AnimatedTabIcon } from '@/components/tabBar/AnimatedTabIcon';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

const mockStrokeUpdates: unknown[] = [];
const mockWithTiming = jest.fn((value: unknown) => value);
const mockWithRepeat = jest.fn((value: unknown) => value);

jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: 'AnimatedView', createAnimatedComponent: (component: unknown) => component },
  cancelAnimation: jest.fn(),
  Easing: { bezier: () => ({ factory: () => (progress: number) => progress }) },
  interpolateColor: () => '#BFBFBF',
  processColor: () => -4210753,
  useAnimatedProps: (
    update: () => Record<string, unknown>,
    _dependencies: unknown,
    adapt?: (props: Record<string, unknown>) => void,
  ) => {
    const props = update();
    adapt?.(props);
    mockStrokeUpdates.push(props.stroke);
    return props;
  },
  useAnimatedStyle: () => ({}),
  useReducedMotion: () => false,
  useSharedValue: (value: unknown) =>
    jest.requireActual<typeof React>('react').useRef({ value }).current,
  withRepeat: (value: unknown) => mockWithRepeat(value),
  withTiming: (value: unknown) => mockWithTiming(value),
}));

afterEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  mockStrokeUpdates.length = 0;
});

it('plays the Card animation once each time the tab gains focus', () => {
  let renderer: ReturnType<typeof create>;
  act(() => {
    renderer = create(<AnimatedTabIcon name="card" focused={false} />);
  });
  expect(mockWithTiming).not.toHaveBeenCalled();

  act(() => renderer.update(<AnimatedTabIcon name="card" focused />));
  expect(mockWithTiming).toHaveBeenCalledTimes(1);
  act(() => renderer.update(<AnimatedTabIcon name="card" focused size={34} />));
  expect(mockWithTiming).toHaveBeenCalledTimes(1);

  act(() => renderer.update(<AnimatedTabIcon name="card" focused={false} />));
  act(() => renderer.update(<AnimatedTabIcon name="card" focused />));
  expect(mockWithTiming).toHaveBeenCalledTimes(2);
  expect(mockWithRepeat).not.toHaveBeenCalled();
  act(() => renderer.unmount());
});

it.each([
  ['android', '#BFBFBF'],
  ['ios', '#BFBFBF'],
  ['web', { type: 0, payload: -4210753 }],
] as const)('passes the Card stroke in the format expected on %s', (platform, stroke) => {
  jest.replaceProperty(Platform, 'OS', platform);
  let renderer: ReturnType<typeof create>;
  act(() => {
    renderer = create(<AnimatedTabIcon name="card" focused />);
  });
  expect(mockStrokeUpdates).toEqual([stroke]);
  act(() => renderer.unmount());
});
