/**
 * The web half of bot protection: a fresh, single-use Turnstile token on each
 * recovery, signup and account-lookup request, solved by one invisible widget,
 * and never a broken request when Turnstile can't produce one.
 */
import {
  getBotProtectionHeaders,
  INTERACTIVE_TIMEOUT_MS,
  prefetchBotProtection,
  PROMPT_TITLE,
  resetBotProtectionForTests,
  startBotProtection,
  TOKEN_TIMEOUT_MS,
  TURNSTILE_HEADER,
} from '@/lib/botProtection.web';

jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_TURNSTILE_SITE_KEY: 'site-key' }));

type Callbacks = {
  callback: (token: string) => void;
  'error-callback': () => boolean;
  'before-interactive-callback': () => void;
};

/** Just enough of an element for the widget's container and its prompt. */
type FakeElement = {
  tag: string;
  style: Record<string, string>;
  attributes: Record<string, string>;
  children: FakeElement[];
  textContent: string;
  onclick: (() => void) | null;
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
  appendChild: (child: FakeElement) => void;
};

describe('getBotProtectionHeaders (web, Turnstile)', () => {
  let callbacks: Callbacks;
  let render: jest.Mock;
  let execute: jest.Mock;
  let reset: jest.Mock;
  /** What the next execute() answers with: a token, an error, or nothing. */
  let nextOutcome: { token?: string; error?: boolean } | null;
  let elements: FakeElement[];

  const globals = globalThis as unknown as Record<string, unknown>;

  const byTestId = (id: string) => {
    const found = elements.find(node => node.attributes['data-testid'] === id);
    if (!found) throw new Error(`no element ${id}`);
    return found;
  };
  /** Whether the prompt is asking: a dialog with its title showing. */
  const asking = () =>
    byTestId('turnstile-prompt').attributes.role === 'dialog' &&
    byTestId('turnstile-prompt-title').style.display === 'block';

  beforeEach(() => {
    jest.useRealTimers();
    resetBotProtectionForTests();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    nextOutcome = { token: 'turnstile-1' };

    render = jest.fn((_container: unknown, options: Callbacks) => {
      callbacks = options;
      return 'widget-1';
    });
    execute = jest.fn(() => {
      const outcome = nextOutcome;
      if (outcome?.token) callbacks.callback(outcome.token);
      else if (outcome?.error) callbacks['error-callback']();
    });
    reset = jest.fn();

    elements = [];
    const element = (tag: string): FakeElement => {
      const node: FakeElement = {
        tag,
        style: {},
        attributes: {},
        children: [],
        textContent: '',
        onclick: null,
        setAttribute: (name, value) => {
          node.attributes[name] = value;
        },
        removeAttribute: name => {
          delete node.attributes[name];
        },
        appendChild: child => {
          node.children.push(child);
        },
      };
      elements.push(node);
      return node;
    };
    globals.window = { turnstile: { render, execute, reset } };
    globals.document = {
      createElement: jest.fn(element),
      body: { appendChild: jest.fn() },
      head: { appendChild: jest.fn() },
    };
  });

  afterEach(() => {
    delete globals.window;
    delete globals.document;
  });

  it('sends a Turnstile token, rendering one invisible widget', async () => {
    await expect(getBotProtectionHeaders()).resolves.toEqual({
      [TURNSTILE_HEADER]: 'turnstile-1',
    });
    expect(render).toHaveBeenCalledWith(
      byTestId('turnstile-widget'),
      expect.objectContaining({
        sitekey: 'site-key',
        execution: 'execute',
        appearance: 'interaction-only',
        theme: 'dark',
      }),
    );
    expect(execute).toHaveBeenCalledWith('widget-1');
    // Nothing on screen, and nothing in the way of the page.
    expect(asking()).toBe(false);
    expect(byTestId('turnstile-prompt').style.pointerEvents).toBe('none');
  });

  describe('when Cloudflare asks the person to tick the box', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      // The challenge turns interactive instead of answering.
      execute.mockImplementation(() => callbacks['before-interactive-callback']());
    });

    it('says so in a centred card holding the checkbox, and waits longer', async () => {
      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(0);

      expect(asking()).toBe(true);
      const overlay = byTestId('turnstile-prompt');
      expect(overlay.attributes['aria-modal']).toBe('true');
      expect(overlay.style.pointerEvents).toBe('auto');
      expect(byTestId('turnstile-prompt-title').textContent).toBe(PROMPT_TITLE);
      expect(byTestId('turnstile-prompt-card').children).toContain(byTestId('turnstile-widget'));

      // Past the invisible challenge's limit, the person still has time.
      await jest.advanceTimersByTimeAsync(TOKEN_TIMEOUT_MS + 1_000);
      callbacks.callback('ticked');

      await expect(headers).resolves.toEqual({ [TURNSTILE_HEADER]: 'ticked' });
      expect(asking()).toBe(false);
    });

    it('gives up after the longer wait when the box is never ticked', async () => {
      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(INTERACTIVE_TIMEOUT_MS);

      await expect(headers).resolves.toEqual({});
      expect(asking()).toBe(false);
    });

    it('lets the person cancel, and the next request starts afresh', async () => {
      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(0);
      byTestId('turnstile-prompt-cancel').onclick?.();

      await expect(headers).resolves.toEqual({});
      expect(asking()).toBe(false);

      // A late answer from the abandoned challenge settles nothing.
      callbacks.callback('late');

      execute.mockImplementation(() => callbacks.callback('turnstile-2'));
      await expect(getBotProtectionHeaders()).resolves.toEqual({
        [TURNSTILE_HEADER]: 'turnstile-2',
      });
      expect(reset).toHaveBeenCalledWith('widget-1');
      expect(render).toHaveBeenCalledTimes(1);
    });
  });

  it('gets a fresh token per request, reusing the widget', async () => {
    await getBotProtectionHeaders();
    nextOutcome = { token: 'turnstile-2' };

    await expect(getBotProtectionHeaders()).resolves.toEqual({
      [TURNSTILE_HEADER]: 'turnstile-2',
    });
    expect(render).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledWith('widget-1');
  });

  it('solves concurrent requests one at a time, each with its own token', async () => {
    let count = 0;
    execute.mockImplementation(() => {
      count += 1;
      const token = `turnstile-${count}`;
      setTimeout(() => callbacks.callback(token), 0);
    });

    const [first, second] = await Promise.all([
      getBotProtectionHeaders(),
      getBotProtectionHeaders(),
    ]);
    expect([first[TURNSTILE_HEADER], second[TURNSTILE_HEADER]]).toEqual([
      'turnstile-1',
      'turnstile-2',
    ]);
  });

  it('sends nothing when the challenge fails', async () => {
    nextOutcome = { error: true };
    await expect(getBotProtectionHeaders()).resolves.toEqual({});
  });

  it('gives up on an abandoned challenge without hanging the request', async () => {
    jest.useFakeTimers();
    nextOutcome = null;

    const headers = getBotProtectionHeaders();
    await jest.advanceTimersByTimeAsync(30_000);

    await expect(headers).resolves.toEqual({});
  });

  it('gives up on a stalled script download, and tries again on the next request', async () => {
    jest.useFakeTimers();
    const turnstile = (globals.window as { turnstile?: unknown }).turnstile;
    delete (globals.window as { turnstile?: unknown }).turnstile;
    const scripts: { onload: (() => void) | null }[] = [];
    (globals.document as { head: { appendChild: jest.Mock } }).head.appendChild = jest.fn(script =>
      scripts.push(script),
    );

    // The download never finishes: neither onload nor onerror fires.
    const stalled = getBotProtectionHeaders();
    await jest.advanceTimersByTimeAsync(10_000);
    await expect(stalled).resolves.toEqual({});

    // The next request loads the script afresh, and this time it arrives.
    const retried = getBotProtectionHeaders();
    await jest.advanceTimersByTimeAsync(0);
    expect(scripts).toHaveLength(2);
    (globals.window as { turnstile?: unknown }).turnstile = turnstile;
    scripts[1].onload?.();

    await expect(retried).resolves.toEqual({ [TURNSTILE_HEADER]: 'turnstile-1' });
  });

  describe('getting ready ahead of the request', () => {
    const withoutLoadedScript = () => {
      const turnstile = (globals.window as { turnstile?: unknown }).turnstile;
      delete (globals.window as { turnstile?: unknown }).turnstile;
      const scripts: { src?: string; onload: (() => void) | null }[] = [];
      (globals.document as { head: { appendChild: jest.Mock } }).head.appendChild = jest.fn(
        script => scripts.push(script),
      );
      const arrive = (index: number) => {
        (globals.window as { turnstile?: unknown }).turnstile = turnstile;
        scripts[index].onload?.();
      };
      return { scripts, arrive };
    };

    it('loads nothing at launch: Cloudflare is fetched only where it is needed', () => {
      const { scripts } = withoutLoadedScript();
      startBotProtection();
      expect(scripts).toHaveLength(0);
    });

    it('prefetch loads the script but solves no challenge, as tokens are single-use', async () => {
      const { scripts, arrive } = withoutLoadedScript();

      prefetchBotProtection();
      expect(scripts).toHaveLength(1);
      expect(scripts[0].src).toContain('challenges.cloudflare.com/turnstile');

      // The request reuses that download.
      const headers = getBotProtectionHeaders();
      arrive(0);
      await expect(headers).resolves.toEqual({ [TURNSTILE_HEADER]: 'turnstile-1' });
      expect(scripts).toHaveLength(1);
      expect(execute).toHaveBeenCalledTimes(1);
    });

    it('never throws from a prefetch whose script fails to load', async () => {
      const { scripts } = withoutLoadedScript();
      prefetchBotProtection();
      (scripts[0] as unknown as { onerror: () => void }).onerror();
      await Promise.resolve();

      // The request tries the download again.
      const headers = getBotProtectionHeaders();
      await Promise.resolve();
      expect(scripts).toHaveLength(2);
      (scripts[1] as unknown as { onerror: () => void }).onerror();
      await expect(headers).resolves.toEqual({});
    });
  });
});
