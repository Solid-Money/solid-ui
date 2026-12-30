import React from 'react';

import UnsupportedExchangeWarning from '@/components/DepositOption/UnsupportedExchangeWarning';
import { openHelpLink } from '@/lib/help/links';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/Tooltip', () => 'TooltipPopover');
jest.mock('@/lib/help/links', () => ({ openHelpLink: jest.fn() }));

const render = (element: React.ReactElement) => {
  let tree: any;
  act(() => {
    tree = create(element);
  });
  return tree;
};

const texts = (tree: any) =>
  tree.root.findAllByType('Text').map((node: any) => node.props.children);

const TITLE = 'Don’t deposit from MEXC or KuCoin';
const BODY =
  'These deposits are not supported. The funds can be frozen and won’t reach your Solid balance.';

test('names MEXC and KuCoin, and keeps the reason in the tooltip', () => {
  const tree = render(<UnsupportedExchangeWarning />);

  expect(texts(tree)).toEqual([TITLE]);
  expect(tree.root.findByType('TooltipPopover').props.text).toBe(BODY);
});

test('has no "Learn more" until there is an article for it', () => {
  const tree = render(<UnsupportedExchangeWarning />);

  expect(tree.root.findAllByProps({ accessibilityRole: 'link' })).toHaveLength(0);
});

test('"Learn more" opens the article it is given', () => {
  const url = 'https://support.solid.xyz/en/articles/1-unsupported-exchanges';
  const tree = render(<UnsupportedExchangeWarning learnMoreUrl={url} />);

  expect(texts(tree)).toEqual([TITLE, 'Learn more']);
  const [link] = tree.root.findAll(
    (node: any) =>
      node.props.accessibilityRole === 'link' && typeof node.props.onPress === 'function',
  );
  act(() => link.props.onPress());
  expect(openHelpLink).toHaveBeenCalledWith(url);
});
