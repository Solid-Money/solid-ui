import { cardParts, promptParts } from './agents';

const SKILL = 'https://accounts.solid.xyz/accounts/v1/ai/skill.md?agent=codex';

it('sets the address in a prompt apart, without the full stop after it', () => {
  expect(promptParts(`Read ${SKILL}. Then set up Solid AI API for me.`)).toEqual([
    { text: 'Read ', url: false },
    { text: SKILL, url: true },
    { text: '. Then set up Solid AI API for me.', url: false },
  ]);
});

it('keeps a prompt without an address whole, and an address on its own', () => {
  expect(promptParts('Set me up.')).toEqual([{ text: 'Set me up.', url: false }]);
  expect(promptParts(SKILL)).toEqual([{ text: SKILL, url: true }]);
  expect(promptParts('')).toEqual([]);
});

it('finds each address in a prompt, and keeps its closing bracket out', () => {
  expect(promptParts('(see http://a.example/x) and https://b.example/y?z=1,')).toEqual([
    { text: '(see ', url: false },
    { text: 'http://a.example/x', url: true },
    { text: ') and ', url: false },
    { text: 'https://b.example/y?z=1', url: true },
    { text: ',', url: false },
  ]);
});

it('shows a connector’s sentence, then the address that Copy gives', () => {
  const connector = {
    kind: 'connector' as const,
    text: ' In ChatGPT, add a connector with this URL: ',
    copy: 'https://accounts.solid.xyz/mcp',
  };
  expect(cardParts(connector)).toEqual([
    { text: 'In ChatGPT, add a connector with this URL:', url: false },
    { text: 'https://accounts.solid.xyz/mcp', url: true },
  ]);
  expect(cardParts({ ...connector, text: '' })).toEqual([
    { text: 'https://accounts.solid.xyz/mcp', url: true },
  ]);
  expect(cardParts({ kind: 'prompt', text: `Read ${SKILL}`, copy: `Read ${SKILL}` })).toEqual([
    { text: 'Read ', url: false },
    { text: SKILL, url: true },
  ]);
});
