import React from 'react';
import { Image } from 'expo-image';

import AiApiModelLogo from '@/components/AiApi/AiApiModelLogo';
import { Text } from '@/components/ui/text';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: () => null }));
jest.mock('@/components/ui/text', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Text };
});
jest.mock('@/components/AiApi/modelBrand', () => ({ modelBrand: () => 42 }));

it('shows initials when both logo sources fail, without retrying the remote logo', () => {
  const logoUrl = 'https://cdn.example.test/brand.png';
  let root: ReturnType<typeof create>;
  act(() => {
    root = create(
      <AiApiModelLogo model={{ name: 'DeepSeek Flash', provider: 'DeepSeek', logoUrl }} />,
    );
  });

  expect(root.root.findByType(Image).props.source).toEqual({ uri: logoUrl });
  act(() => root.root.findByType(Image).props.onError());
  expect(root.root.findByType(Image).props.source).toBe(42);
  act(() => root.root.findByType(Image).props.onError());
  expect(root.root.findAllByType(Image)).toHaveLength(0);
  expect(root.root.findByType(Text).props.children).toBe('D');

  act(() => root.unmount());
});
