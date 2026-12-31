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

type Listener = (event: unknown) => void;

/** Just enough of an element for the widget's container and its prompt. */
type FakeElement = {
  tag: string;
  nodeType: number;
  style: Record<string, string>;
  attributes: Record<string, string>;
  children: FakeElement[];
  textContent: string;
  onclick: (() => void) | null;
  isConnected: boolean;
  setAttribute: (name: string, value: string) => void;
  removeAttribute: (name: string) => void;
  appendChild: (child: FakeElement) => void;
  contains: (other: unknown) => boolean;
  focus: () => void;
  handlers: Record<string, Listener[]>;
  addEventListener: (type: string, listener: Listener) => void;
};

/** Elements a browser focuses without a tabindex; any other needs one. */
const NATIVELY_FOCUSABLE = new Set(['button', 'input', 'a', 'select', 'textarea']);

describe('getBotProtectionHeaders (web, Turnstile)', () => {
  let callbacks: Callbacks;
  let render: jest.Mock;
  let execute: jest.Mock;
  let reset: jest.Mock;
  /** What the next execute() answers with: a token, an error, or nothing. */
  let nextOutcome: { token?: string; error?: boolean } | null;
  let elements: FakeElement[];
  let element: (tag: string) => FakeElement;
  /** Listeners on the window and the body, by `window:keydown`, `body:focusout`, ... */
  let listeners: Map<string, Set<Listener>>;
  /** The page's own button the person pressed to send the request. */
  let pageButton: FakeElement;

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
  /** Whether any of the widget shows or takes clicks. */
  const widgetReachable = () =>
    byTestId('turnstile-widget').style.visibility !== 'hidden' &&
    byTestId('turnstile-prompt-card').style.pointerEvents !== 'none';
  const activeElement = () => (globals.document as { activeElement: unknown }).activeElement;
  const fakeEvent = (fields: Record<string, unknown>) => ({
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
    ...fields,
  });
  /** An event reaching the window (capturing) or the body (bubbling). */
  const fire = (where: 'window' | 'body', type: string, fields: Record<string, unknown> = {}) => {
    const event = fakeEvent({ type, ...fields });
    listeners.get(`${where}:${type}`)?.forEach(listener => listener(event));
    return event;
  };
  const pressKey = (key: string, shiftKey = false) => fire('window', 'keydown', { key, shiftKey });
  const listening = (where: string) => ({
    addEventListener: jest.fn((type: string, listener: Listener) => {
      const key = `${where}:${type}`;
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)?.add(listener);
    }),
    removeEventListener: jest.fn((type: string, listener: Listener) => {
      listeners.get(`${where}:${type}`)?.delete(listener);
    }),
  });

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
    element = (tag: string): FakeElement => {
      const node: FakeElement = {
        tag,
        nodeType: 1,
        style: {},
        attributes: {},
        children: [],
        textContent: '',
        onclick: null,
        isConnected: true,
        setAttribute: (name, value) => {
          node.attributes[name] = value;
        },
        removeAttribute: name => {
          delete node.attributes[name];
        },
        appendChild: child => {
          node.children.push(child);
        },
        contains: other => other === node || node.children.some(child => child.contains(other)),
        focus: () => {
          // As in a browser: a plain element takes focus only with a tabindex.
          if (!NATIVELY_FOCUSABLE.has(tag) && !('tabindex' in node.attributes)) return;
          (globals.document as { activeElement: unknown }).activeElement = node;
        },
        handlers: {},
        addEventListener: (type, listener) => {
          (node.handlers[type] ??= []).push(listener);
        },
      };
      elements.push(node);
      return node;
    };
    listeners = new Map();
    const body = { appendChild: jest.fn(), ...listening('body') };
    globals.window = { turnstile: { render, execute, reset }, ...listening('window') };
    globals.document = {
      createElement: jest.fn(element),
      body,
      head: { appendChild: jest.fn() },
      activeElement: body,
    };
    pageButton = element('button');
    pageButton.focus();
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
    // Nothing on screen, and nothing in the way of the page or its focus.
    expect(asking()).toBe(false);
    expect(byTestId('turnstile-prompt').style.pointerEvents).toBe('none');
    expect(widgetReachable()).toBe(false);
    expect(activeElement()).toBe(pageButton);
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
      expect(widgetReachable()).toBe(true);
      // Keyboard focus moves into the dialog, just ahead of the checkbox.
      expect(activeElement()).toBe(byTestId('turnstile-prompt-card'));

      // Past the invisible challenge's limit, the person still has time.
      await jest.advanceTimersByTimeAsync(TOKEN_TIMEOUT_MS + 1_000);
      callbacks.callback('ticked');

      await expect(headers).resolves.toEqual({ [TURNSTILE_HEADER]: 'ticked' });
      expect(asking()).toBe(false);
      // The tick doesn't linger, and focus is back on the page's button.
      expect(widgetReachable()).toBe(false);
      expect(activeElement()).toBe(pageButton);
    });

    it('keeps Tab inside the dialog while it asks', async () => {
      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(0);
      const card = byTestId('turnstile-prompt-card');
      const cancel = byTestId('turnstile-prompt-cancel');

      // Tab past Cancel wraps to the card, so the checkbox is next.
      cancel.focus();
      expect(pressKey('Tab').preventDefault).toHaveBeenCalled();
      expect(activeElement()).toBe(card);
      // Shift+Tab from the card wraps to Cancel.
      expect(pressKey('Tab', true).preventDefault).toHaveBeenCalled();
      expect(activeElement()).toBe(cancel);
      // Tab from the card to the checkbox is the browser's own, and the card's.
      card.focus();
      const next = pressKey('Tab');
      expect(next.preventDefault).not.toHaveBeenCalled();
      expect(next.stopPropagation).toHaveBeenCalled();

      // Shift+Tab out of the checkbox's frame lands on the page: back to Cancel.
      pageButton.focus();
      expect(fire('window', 'focusin', { target: pageButton }).stopPropagation).toHaveBeenCalled();
      expect(activeElement()).toBe(cancel);

      callbacks.callback('ticked');
      await headers;
      // Closed: the page's keys and focus are its own again.
      expect([...listeners.values()].every(set => set.size === 0)).toBe(true);
    });

    it('sits above the dialog the request came from, which neither takes focus back nor closes', async () => {
      // The change-email dialog is open, its field focused. Like Radix's, its
      // focus trap, Escape and press-outside listeners are on the document.
      const field = element('input');
      field.focus();
      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(0);
      const overlay = byTestId('turnstile-prompt');
      const card = byTestId('turnstile-prompt-card');
      expect(activeElement()).toBe(card);

      // Focus leaving the field for the card, and arriving there, stops short
      // of the document (focusout on the body, after React's own onBlur).
      expect(
        fire('body', 'focusout', { target: field, relatedTarget: card }).stopPropagation,
      ).toHaveBeenCalled();
      expect(fire('window', 'focus', { target: card }).stopPropagation).toHaveBeenCalled();
      expect(fire('window', 'focusin', { target: card }).stopPropagation).toHaveBeenCalled();
      // The window regaining focus (back from another tab) is left alone.
      expect(
        fire('window', 'focus', { target: globals.window }).stopPropagation,
      ).not.toHaveBeenCalled();
      expect(activeElement()).toBe(card);

      // A press on the card isn't a press outside the dialog.
      const press = fakeEvent({ type: 'pointerdown' });
      overlay.handlers.pointerdown?.forEach(handler => handler(press));
      expect(press.stopPropagation).toHaveBeenCalled();

      // Escape cancels the check, and only the check.
      const escape = pressKey('Escape');
      expect(escape.preventDefault).toHaveBeenCalled();
      expect(escape.stopPropagation).toHaveBeenCalled();
      await expect(headers).resolves.toEqual({});
      expect(asking()).toBe(false);
      expect(activeElement()).toBe(field);
    });

    it('stays visible to screen readers under a dialog that hid the rest of the page', async () => {
      // A first check builds the card, and is cancelled.
      const first = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(0);
      byTestId('turnstile-prompt-cancel').onclick?.();
      await first;
      // A dialog opens and hides the page's other nodes, the card's overlay too.
      byTestId('turnstile-prompt').setAttribute('aria-hidden', 'true');

      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(0);
      expect(asking()).toBe(true);
      expect(byTestId('turnstile-prompt').attributes['aria-hidden']).toBeUndefined();

      callbacks.callback('ticked');
      await expect(headers).resolves.toEqual({ [TURNSTILE_HEADER]: 'ticked' });
    });

    it('gives up after the longer wait when the box is never ticked', async () => {
      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(INTERACTIVE_TIMEOUT_MS);

      await expect(headers).resolves.toEqual({});
      expect(asking()).toBe(false);
      // The unticked box neither shows nor catches clicks on the page.
      expect(widgetReachable()).toBe(false);
      expect(activeElement()).toBe(pageButton);
    });

    it('lets the person cancel, and the next request starts afresh', async () => {
      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(0);
      const cancel = byTestId('turnstile-prompt-cancel');
      cancel.focus();
      cancel.onclick?.();

      await expect(headers).resolves.toEqual({});
      expect(asking()).toBe(false);
      // The unticked box is gone, and focus is back where the person was, not
      // on the page's body.
      expect(widgetReachable()).toBe(false);
      expect(activeElement()).toBe(pageButton);

      // A late answer from the abandoned challenge settles nothing.
      callbacks.callback('late');

      execute.mockImplementation(() => {
        // The same widget is shown again for the new challenge.
        expect(widgetReachable()).toBe(true);
        callbacks.callback('turnstile-2');
      });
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
