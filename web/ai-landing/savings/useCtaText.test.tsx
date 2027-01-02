import React from 'react';

import { fetchAiCtaText } from '@/lib/aiFirebase';

import { useCtaText } from './useCtaText';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/lib/aiFirebase', () => ({ fetchAiCtaText: jest.fn() }));
const fetchText = fetchAiCtaText as jest.Mock;

const show = async (tested: boolean) => {
  const ctas: ReturnType<typeof useCtaText>[] = [];
  function Button() {
    ctas.push(useCtaText(tested));
    return null;
  }
  await act(async () => {
    create(<Button />);
  });
  return ctas;
};

const globals = globalThis as unknown as { window: { location?: unknown } };
const { location } = globals.window;
beforeEach(() => {
  fetchText.mockReset();
  globals.window.location = { href: 'https://app.solid.xyz/ai4?ad=x' };
});
afterAll(() => {
  globals.window.location = location;
});

it('starts with the default text and then shows the one from Firebase', async () => {
  fetchText.mockResolvedValue('From Firebase');
  const ctas = await show(true);
  expect(ctas[0]).toEqual({ text: 'Get API key' });
  expect(ctas.at(-1)).toEqual({ text: 'From Firebase', status: 'remote' });
  expect(fetchText).toHaveBeenCalledWith('https://app.solid.xyz/ai4?ad=x');
});

it('keeps the default text when Firebase has none', async () => {
  fetchText.mockResolvedValue('');
  expect((await show(true)).at(-1)).toEqual({ text: 'Get API key', status: 'default' });
});

it('tells the default text from Firebase apart from no answer', async () => {
  fetchText.mockResolvedValue('Get API key');
  expect((await show(true)).at(-1)).toEqual({ text: 'Get API key', status: 'remote' });
});

it('does not ask Firebase on the other landing pages', async () => {
  expect(await show(false)).toEqual([{ text: 'Get API key' }]);
  expect(fetchText).not.toHaveBeenCalled();
});
