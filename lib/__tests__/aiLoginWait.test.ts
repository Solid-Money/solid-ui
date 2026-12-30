import { keepAiLoginWait, mailboxOf, readAiLoginWait } from '@/lib/aiLoginWait';

const globals = globalThis as unknown as { window?: any };
const previous = globals.window;
let kept: Record<string, string>;

beforeEach(() => {
  kept = {};
  globals.window = {
    sessionStorage: {
      setItem: (key: string, value: string) => void (kept[key] = value),
      getItem: (key: string) => kept[key] ?? null,
      removeItem: (key: string) => void delete kept[key],
    },
  };
});
afterEach(() => {
  globals.window = previous;
});

it('remembers a sent link for as long as it works', () => {
  const wait = { email: 'a@example.com', sentAt: 1_000, resendAt: 61_000 };
  keepAiLoginWait(wait);
  expect(readAiLoginWait(2_000)).toEqual(wait);
  expect(readAiLoginWait(1_000 + 15 * 60_000)).toBeNull();
  keepAiLoginWait(null);
  expect(readAiLoginWait(2_000)).toBeNull();
});

it('takes nothing for an answer when storage is blocked or holds something else', () => {
  kept['solid-ai-login'] = '{"email":1}';
  expect(readAiLoginWait()).toBeNull();
  globals.window = {};
  expect(() => keepAiLoginWait(null)).not.toThrow();
  expect(readAiLoginWait()).toBeNull();
});

it.each([
  ['Maya@Gmail.com ', 'Gmail'],
  ['a@hotmail.co.uk', 'Outlook'],
  ['a@pm.me', 'Proton Mail'],
  ['a@solid.xyz', undefined],
  ['a@yahoo.com.br', 'Yahoo Mail'],
  ['a@live.fr', 'Outlook'],
  ['a@gmail.com.evil.test', undefined],
  ['a@yahoo.com.evil.test', undefined],
  ['a@live.evil.test', undefined],
])('knows where %s reads its mail', (email, name) => {
  expect(mailboxOf(email)?.name).toBe(name);
});
