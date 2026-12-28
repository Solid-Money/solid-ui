import React from 'react';

import AiApiModelSearch from '@/components/AiApi/AiApiModelSearch';

import type { AiApiModel } from '@/lib/types/ai-api';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('lucide-react-native', () => ({ Search: () => null, X: () => null }));
jest.mock('@/components/ui/text', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return { Text };
});
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

it('replaces the active capability and lets the user clear it without clearing the lab', () => {
  const models: AiApiModel[] = [
    {
      id: 'media',
      name: 'Media',
      provider: 'Lab',
      logoUrl: null,
      inputUsdPerMTok: 1,
      outputUsdPerMTok: 1,
      officialInputUsdPerMTok: null,
      officialOutputUsdPerMTok: null,
      capabilities: ['image', 'image-video'],
    },
  ];
  const onFiltersChange = jest.fn();
  const render = (capabilities: AiApiModel['capabilities'] = []) => (
    <AiApiModelSearch
      models={models}
      labScope={models}
      filters={{ maker: 'Lab', capabilities }}
      onFiltersChange={onFiltersChange}
      value=""
      onChange={jest.fn()}
      empty={false}
    />
  );
  let root: ReturnType<typeof create>;
  act(() => {
    root = create(render(['image']));
  });
  const pressVideo = () => root.root.findByProps({ accessibilityLabel: 'Video' }).props.onPress();
  act(pressVideo);
  expect(onFiltersChange).toHaveBeenLastCalledWith({ maker: 'Lab', capabilities: ['image-video'] });
  act(() => root.update(render(['image-video'])));
  act(pressVideo);
  expect(onFiltersChange).toHaveBeenLastCalledWith({ maker: 'Lab', capabilities: [] });
  act(() => root.unmount());
});

it('can reveal the eighth matching lab while keeping a selected lab with zero results', () => {
  const models: AiApiModel[] = Array.from({ length: 9 }, (_, index) => ({
    id: `model-${index}`,
    name: `Model ${index}`,
    provider: `Lab ${index}`,
    logoUrl: null,
    inputUsdPerMTok: 1,
    outputUsdPerMTok: 1,
    officialInputUsdPerMTok: null,
    officialOutputUsdPerMTok: null,
    capabilities: index === 0 ? ['chat'] : ['coding'],
  }));
  let root: ReturnType<typeof create>;
  act(() => {
    root = create(
      <AiApiModelSearch
        models={models}
        labScope={models}
        filters={{ maker: 'Lab 0', capabilities: ['coding'] }}
        onFiltersChange={jest.fn()}
        value=""
        onChange={jest.fn()}
        empty
      />,
    );
  });

  const buttons = () =>
    root.root.findAll(
      (item: { props: { accessibilityRole?: string; onPress?: () => void } }) =>
        item.props.accessibilityRole === 'button' && typeof item.props.onPress === 'function',
    );
  const labIsShown = (label: string) =>
    buttons().some(
      (item: { props: { accessibilityLabel?: string } }) => item.props.accessibilityLabel === label,
    );
  expect(labIsShown('Lab 0, 0 models')).toBe(true);
  expect(labIsShown('Lab 8, 1 model')).toBe(false);

  const expand = buttons().find(
    (item: { props: { accessibilityState?: { expanded?: boolean } } }) =>
      item.props.accessibilityState?.expanded === false,
  );
  expect(expand).toBeDefined();
  act(() => expand.props.onPress());

  expect(labIsShown('Lab 0, 0 models')).toBe(true);
  expect(labIsShown('Lab 8, 1 model')).toBe(true);
  act(() => root.unmount());
});
