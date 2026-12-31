import React from 'react';

import { SetupPrompt } from './AgentSetup';

import type { AiApiAgentPrompt } from '@/lib/api/ai-api';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * Mocks are named `mock*` because jest.mock factories are hoisted above every
 * other line of this file.
 */
const mockTrack = jest.fn();
jest.mock('@/web/ai-landing/leave', () => ({
  track: (...args: unknown[]) => mockTrack(...args),
}));
jest.mock('@/lib/api/ai-api', () => ({ fetchAiApiAgentSetup: jest.fn() }));
jest.mock('./art', () => ({
  agentLogos: { 'claude-code': 'claude-code.svg', chatgpt: 'openai.svg' },
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));

const SKILL = 'https://accounts.example.test/accounts/v1/ai/skill.md?agent=claude-code';
const agents: AiApiAgentPrompt[] = [
  {
    id: 'claude-code',
    label: 'Claude Code',
    kind: 'prompt',
    text: `Read ${SKILL} and set me up.`,
    copy: `Read ${SKILL} and set me up.`,
  },
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    kind: 'connector',
    text: 'In ChatGPT, add a connector with this URL:',
    copy: 'https://accounts.example.test/mcp',
  },
  { id: 'custom', label: 'Custom agent', kind: 'prompt', text: 'Set me up.', copy: 'Set me up.' },
];

const globals = globalThis as unknown as { navigator?: unknown; document?: unknown };
const previous = {
  navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'),
  document: Object.getOwnPropertyDescriptor(globalThis, 'document'),
};
const writeText = jest.fn();
const mounted: { unmount: () => void }[] = [];

beforeEach(() => {
  mockTrack.mockReset();
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { clipboard: { writeText } },
  });
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { addEventListener: jest.fn(), removeEventListener: jest.fn(), activeElement: null },
  });
});
afterEach(() => {
  act(() => mounted.splice(0).forEach(tree => tree.unmount()));
  for (const name of ['navigator', 'document'] as const) {
    const descriptor = previous[name];
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else delete globals[name];
  }
});

const textOf = (node: any): string =>
  (node.children ?? [])
    .map((child: any) => (typeof child === 'string' ? child : textOf(child)))
    .join('');

const render = () => {
  let tree: any;
  act(() => {
    tree = create(<SetupPrompt agents={agents} />, {
      createNodeMock: () => ({ focus: jest.fn(), contains: () => true }),
    });
  });
  mounted.push(tree);
  const root = tree.root;
  return {
    tree,
    body: () => textOf(root.findByProps({ className: 'prompt-body' })),
    url: () => root.findAllByProps({ className: 'prompt-url' }).map(textOf),
    copyButton: () => root.findByProps({ className: 'prompt-copy' }),
    picker: () => root.findByProps({ 'aria-haspopup': 'menu' }),
    rows: () => root.findAllByProps({ role: 'menuitemradio' }),
  };
};

it('shows the first agent’s prompt with its address set apart', () => {
  const card = render();
  expect(card.body()).toBe(`Read ${SKILL} and set me up.`);
  expect(card.url()).toEqual([SKILL]);
  expect(card.picker().props['aria-label']).toBe('Agent: Claude Code');
  expect(textOf(card.copyButton())).toBe('Copy prompt');
});

it('lists every agent in order, the chosen one checked, and switches to another', () => {
  const card = render();
  act(() => card.picker().props.onClick());
  expect(card.rows().map((row: any) => textOf(row))).toEqual([
    'Claude Code',
    'ChatGPT',
    'Custom agent',
  ]);
  expect(card.rows().map((row: any) => row.props['aria-checked'])).toEqual([true, false, false]);

  act(() => card.rows()[1].props.onClick());
  expect(card.rows()).toHaveLength(0);
  expect(card.picker().props['aria-label']).toBe('Agent: ChatGPT');
  expect(card.body()).toBe(
    'In ChatGPT, add a connector with this URL:https://accounts.example.test/mcp',
  );
  expect(card.url()).toEqual(['https://accounts.example.test/mcp']);
  expect(textOf(card.copyButton())).toBe('Copy URL');
});

it('copies what the backend says to copy, says so for a moment, and tracks it', async () => {
  jest.useFakeTimers();
  try {
    const card = render();
    act(() => card.picker().props.onClick());
    act(() => card.rows()[2].props.onClick());
    await act(async () => {
      await card.copyButton().props.onClick();
    });
    expect(writeText).toHaveBeenCalledWith('Set me up.');
    expect(mockTrack).toHaveBeenCalledWith('ai_key_agent_prompt_copied', {
      agent: 'custom',
      kind: 'prompt',
      source: 'ai3',
    });
    expect(textOf(card.copyButton())).toBe('Copied');
    expect(card.copyButton().props['data-copied']).toBe(true);

    act(() => {
      jest.advanceTimersByTime(2_000);
    });
    expect(textOf(card.copyButton())).toBe('Copy prompt');
  } finally {
    jest.useRealTimers();
  }
});

it('tells the user to copy by hand when the browser refuses, without tracking a copy', async () => {
  writeText.mockRejectedValue(new Error('denied'));
  const card = render();
  await act(async () => {
    await card.copyButton().props.onClick();
  });
  expect(textOf(card.copyButton())).toBe('Select to copy');
  expect(mockTrack).not.toHaveBeenCalled();
});

it('says nothing of a copy that finishes after another agent is chosen', async () => {
  let finish: () => void = () => {};
  writeText.mockReturnValue(new Promise<void>(resolve => (finish = resolve)));
  const card = render();
  let copying: Promise<void> = Promise.resolve();
  act(() => {
    copying = card.copyButton().props.onClick();
  });
  act(() => card.picker().props.onClick());
  act(() => card.rows()[1].props.onClick());
  await act(async () => {
    finish();
    await copying;
  });
  // The clipboard holds Claude Code's prompt: ChatGPT's button is not "Copied".
  expect(textOf(card.copyButton())).toBe('Copy URL');
  expect(mockTrack).toHaveBeenCalledWith('ai_key_agent_prompt_copied', {
    agent: 'claude-code',
    kind: 'prompt',
    source: 'ai3',
  });
});

it('says it copied the agent shown, after the list drops the one chosen before', async () => {
  const card = render();
  act(() => card.picker().props.onClick());
  act(() => card.rows()[2].props.onClick());
  // The backend's list changes: the custom agent is gone, Claude Code is shown.
  act(() => card.tree.update(<SetupPrompt agents={agents.slice(0, 2)} />));
  expect(card.picker().props['aria-label']).toBe('Agent: Claude Code');
  await act(async () => {
    await card.copyButton().props.onClick();
  });
  expect(writeText).toHaveBeenCalledWith(`Read ${SKILL} and set me up.`);
  expect(textOf(card.copyButton())).toBe('Copied');
});

it('says nothing was copied of an agent shown after the list drops the one copied', async () => {
  const card = render();
  act(() => card.picker().props.onClick());
  act(() => card.rows()[2].props.onClick());
  await act(async () => {
    await card.copyButton().props.onClick();
  });
  expect(textOf(card.copyButton())).toBe('Copied');
  // The backend's list changes before the message goes: Claude Code is shown.
  act(() => card.tree.update(<SetupPrompt agents={agents.slice(0, 2)} />));
  expect(card.picker().props['aria-label']).toBe('Agent: Claude Code');
  expect(textOf(card.copyButton())).toBe('Copy prompt');
});

it('gives an agent named like an object property the generic icon', () => {
  let tree: any;
  act(() => {
    tree = create(
      <SetupPrompt
        agents={[{ id: 'constructor', label: 'Odd', kind: 'prompt', text: 'x', copy: 'x' }]}
      />,
      { createNodeMock: () => ({ focus: jest.fn(), contains: () => true }) },
    );
  });
  mounted.push(tree);
  expect(tree.root.findAllByType('img')).toHaveLength(0);
});
