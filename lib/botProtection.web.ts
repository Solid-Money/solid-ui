/**
 * Proof that a public auth request (recovery, signup, account lookups, email
 * change) comes from a real browser on the web app: a Cloudflare Turnstile
 * token, sent as `X-Turnstile-Token`. The backend verifies it with Cloudflare
 * before mailing a code or answering a lookup (BotProtectionGuard in
 * accounts-service). Native builds use Firebase App Check (botProtection.ts).
 *
 * The widget runs invisibly (`execution: 'execute'`, `appearance:
 * 'interaction-only'`): most visitors never see it. When Cloudflare wants to
 * double-check someone, a centred card says so ("Confirm you're a person"),
 * holds the checkbox and offers Cancel, and the wait grows from 30 seconds to
 * two minutes, as on the native device-check sheet (DeviceCheckHost). The card
 * is a modal dialog: keyboard focus moves into it, Tab stays inside, Escape
 * cancels, and focus goes back where it was when it closes. It sits above any
 * dialog the request came from (the change-email dialog) without that dialog
 * pulling focus back or closing underneath it. Between challenges nothing of
 * the widget shows or takes clicks.
 * Each token is single-use, so every protected request gets a fresh one;
 * requests are queued because one widget solves one challenge at a time.
 *
 * Never throws: with no site key configured, the script blocked, or the
 * challenge abandoned or cancelled, the request goes without a token and the
 * backend decides (monitor mode logs it, enforce refuses it).
 */
import { EXPO_PUBLIC_TURNSTILE_SITE_KEY } from '@/lib/config';

export const TURNSTILE_HEADER = 'X-Turnstile-Token';

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** An invisible challenge: Cloudflare usually answers in a few seconds. */
export const TOKEN_TIMEOUT_MS = 30_000;
/** Once Cloudflare asks the person to tick the box: time to notice it and act. */
export const INTERACTIVE_TIMEOUT_MS = 120_000;
/**
 * A stalled script download fires neither onload nor onerror; without a limit
 * it would hold this request, and every one queued behind it, forever.
 */
const SCRIPT_TIMEOUT_MS = 10_000;

export const PROMPT_TITLE = 'Confirm you’re a person';
export const PROMPT_TEXT = 'Tick the box below to continue.';
const PROMPT_TITLE_ID = 'turnstile-prompt-title';

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string | undefined;
  execute(widgetId: string): void;
  reset(widgetId: string): void;
}

type TurnstileWindow = Window & { turnstile?: TurnstileApi };

/** The challenge in flight, driven by the widget's callbacks and the prompt. */
type InFlight = {
  settle: (token: string | null) => void;
  /** Restarts the challenge's timeout with `ms`. */
  arm: (ms: number) => void;
};

/**
 * Between challenges (idle), during one Cloudflare answers alone (invisible),
 * or while it waits for the person to tick the box (asking).
 */
type PromptState = 'idle' | 'invisible' | 'asking';

/**
 * One overlay, built with the widget and kept for its lifetime: moving the
 * widget's iframe to another parent would reload it and lose the challenge, so
 * only styles change between states.
 */
type Prompt = {
  overlay: HTMLElement;
  card: HTMLElement;
  title: HTMLElement;
  text: HTMLElement;
  slot: HTMLElement;
  cancel: HTMLElement;
  state: PromptState;
  /** What had keyboard focus before the card asked, to give it back after. */
  returnFocus: HTMLElement | null;
};

let scriptLoading: Promise<TurnstileApi> | null = null;
let widgetId: string | undefined;
let prompt: Prompt | undefined;
let inFlight: InFlight | null = null;
let queue: Promise<unknown> = Promise.resolve();

function loadTurnstile(): Promise<TurnstileApi> {
  const existing = (window as TurnstileWindow).turnstile;
  if (existing) return Promise.resolve(existing);

  scriptLoading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    const timer = setTimeout(() => {
      script.onload = null;
      script.onerror = null;
      reject(new Error('Turnstile script timed out'));
    }, SCRIPT_TIMEOUT_MS);
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => {
      clearTimeout(timer);
      const api = (window as TurnstileWindow).turnstile;
      if (api) resolve(api);
      else reject(new Error('Turnstile script loaded without its API'));
    };
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error('Turnstile script failed to load'));
    };
    document.head.appendChild(script);
  }).catch(error => {
    // A blocked script (ad blocker, offline) is retried on the next request.
    scriptLoading = null;
    throw error;
  });
  return scriptLoading;
}

function createPrompt(): Prompt {
  const element = (tag: string, testId: string) => {
    const node = document.createElement(tag);
    node.setAttribute('data-testid', testId);
    return node;
  };
  const overlay = element('div', 'turnstile-prompt');
  const card = element('div', 'turnstile-prompt-card');
  // Focusable from code only: where focus lands as the card asks, so the
  // checkbox is the next Tab and a screen reader starts at the title.
  card.setAttribute('tabindex', '-1');
  const title = element('div', 'turnstile-prompt-title');
  title.setAttribute('id', PROMPT_TITLE_ID);
  title.textContent = PROMPT_TITLE;
  const text = element('div', 'turnstile-prompt-text');
  text.textContent = PROMPT_TEXT;
  // Where Turnstile renders its checkbox; the existing test id is kept.
  const slot = element('div', 'turnstile-widget');
  const cancel = element('button', 'turnstile-prompt-cancel');
  cancel.setAttribute('type', 'button');
  cancel.textContent = 'Cancel';
  cancel.onclick = () => inFlight?.settle(null);
  // Presses on the card stay with the card: a dialog beneath that closes on a
  // press outside itself (Radix's listens on the document) never sees them.
  overlay.addEventListener('pointerdown', event => event.stopPropagation());

  card.appendChild(title);
  card.appendChild(text);
  card.appendChild(slot);
  card.appendChild(cancel);
  overlay.appendChild(card);
  document.body.appendChild(overlay);

  // The app's card and muted text colours (global.css), with fallbacks.
  Object.assign(overlay.style, {
    position: 'fixed',
    top: '0',
    right: '0',
    bottom: '0',
    left: '0',
    display: 'flex',
    justifyContent: 'center',
    boxSizing: 'border-box',
    zIndex: '2147483647',
  });
  Object.assign(card.style, {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    boxSizing: 'border-box',
    textAlign: 'center',
    color: 'hsl(var(--card-foreground, 0 0% 98%))',
    fontFamily: 'inherit',
    outline: 'none',
  });
  Object.assign(title.style, { fontSize: '18px', fontWeight: '600' });
  Object.assign(text.style, {
    fontSize: '15px',
    color: 'hsl(var(--muted-foreground, 0 0% 63%))',
  });
  Object.assign(cancel.style, {
    background: 'none',
    border: 'none',
    borderRadius: '8px',
    color: 'inherit',
    cursor: 'pointer',
    font: 'inherit',
    fontSize: '15px',
    padding: '8px 16px',
  });

  const created: Prompt = {
    overlay,
    card,
    title,
    text,
    slot,
    cancel,
    state: 'idle',
    returnFocus: null,
  };
  showPrompt(created, 'idle');
  return created;
}

/*
 * While the card asks it is the top-most modal, above any dialog the request
 * came from. On the web the change-email form is a Radix dialog: it pulls focus
 * back into itself, closes on Escape and closes on a press outside it, all
 * through listeners on the document. Left alone, it and the card would pass
 * focus back and forth without end. The card's listeners run first (on the
 * window, capturing; focusout on the body, after React's own onBlur) and keep
 * the card's focus and keys from reaching that dialog, whose trap is left as
 * it is for when the card closes.
 */

/** Whether `node` is the card's overlay or inside it (never the window or document). */
function inPrompt(current: Prompt, node: EventTarget | null): boolean {
  return (
    !!node && typeof (node as Node).nodeType === 'number' && current.overlay.contains(node as Node)
  );
}

/**
 * Focus belongs to the card: none of it reaches a dialog beneath. Focus that
 * strays (Shift+Tab out of the checkbox's frame, whose keys this page never
 * sees, lands on the page behind) goes back to Cancel.
 */
function holdFocus(event: FocusEvent) {
  const current = prompt;
  if (current?.state !== 'asking' || event.target === window || event.target === document) return;
  event.stopPropagation();
  if (inPrompt(current, event.target)) return;
  if (event.type === 'focusin' && document.activeElement === event.target) current.cancel.focus();
}

/** Focus leaving for, or moving within, the card: a dialog beneath doesn't pull it back. */
function holdFocusOut(event: FocusEvent) {
  const current = prompt;
  if (current?.state !== 'asking') return;
  if (inPrompt(current, event.target) || inPrompt(current, event.relatedTarget)) {
    event.stopPropagation();
  }
}

/**
 * Escape cancels the check, as Cancel does, and leaves a dialog beneath open.
 * Tab is the card's: past Cancel it wraps to the card, so the checkbox is
 * next, and Shift+Tab from the card wraps to Cancel.
 */
function holdKeys(event: KeyboardEvent) {
  const current = prompt;
  if (current?.state !== 'asking') return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    inFlight?.settle(null);
    return;
  }
  if (event.key !== 'Tab') return;
  event.stopPropagation();
  const active = document.activeElement;
  if (!event.shiftKey && active === current.cancel) {
    event.preventDefault();
    current.card.focus();
  } else if (event.shiftKey && active === current.card) {
    event.preventDefault();
    current.cancel.focus();
  }
}

/**
 * Idle: nothing shows and clicks pass through, though the widget may still
 * hold an unticked box (after Cancel or a timeout) or its tick. Invisible:
 * only the widget's own (normally empty) frame, pinned to the bottom of the
 * page. Asking: a dimmed page and a centred card with the title, the checkbox
 * and Cancel, announced as a modal dialog that holds keyboard focus.
 */
function showPrompt(target: Prompt, state: PromptState) {
  const { overlay, card, title, text, slot, cancel } = target;
  const asking = state === 'asking';
  const wasAsking = target.state === 'asking';
  target.state = state;
  Object.assign(overlay.style, {
    alignItems: asking ? 'center' : 'flex-end',
    padding: asking ? '24px' : '0 0 16px',
    background: asking ? 'rgba(0, 0, 0, 0.6)' : 'transparent',
    pointerEvents: asking ? 'auto' : 'none',
  });
  Object.assign(card.style, {
    gap: asking ? '12px' : '0',
    width: asking ? '100%' : 'auto',
    maxWidth: asking ? '360px' : 'none',
    padding: asking ? '20px' : '0',
    borderRadius: asking ? '16px' : '0',
    background: asking ? 'hsl(var(--card, 0 0% 11%))' : 'transparent',
    // During a challenge the widget stays clickable even if Cloudflare shows
    // it unannounced.
    pointerEvents: state === 'idle' ? 'none' : 'auto',
  });
  // Hidden in place, not moved or removed, so the iframe keeps its challenge.
  slot.style.visibility = state === 'idle' ? 'hidden' : 'visible';
  for (const node of [title, text, cancel]) node.style.display = asking ? 'block' : 'none';
  if (asking) {
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', PROMPT_TITLE_ID);
  } else {
    overlay.removeAttribute('role');
    overlay.removeAttribute('aria-modal');
    overlay.removeAttribute('aria-labelledby');
  }

  if (asking && !wasAsking) {
    const active = document.activeElement as HTMLElement | null;
    target.returnFocus =
      active && active !== document.body && !overlay.contains(active) ? active : null;
    // A dialog opened after the card was built hides the page's other nodes
    // from screen readers (Radix sets aria-hidden), the card's overlay too.
    overlay.removeAttribute('aria-hidden');
    window.addEventListener('focus', holdFocus, true);
    window.addEventListener('focusin', holdFocus, true);
    window.addEventListener('keydown', holdKeys, true);
    document.body.addEventListener('focusout', holdFocusOut);
    card.focus();
  } else if (wasAsking && !asking) {
    window.removeEventListener('focus', holdFocus, true);
    window.removeEventListener('focusin', holdFocus, true);
    window.removeEventListener('keydown', holdKeys, true);
    document.body.removeEventListener('focusout', holdFocusOut);
    // After a tick, Cancel or the timeout, back to what the person was on
    // (the button that sent the request), not the page's body.
    const back = target.returnFocus;
    target.returnFocus = null;
    if (back?.isConnected) back.focus();
  }
}

function solve(turnstile: TurnstileApi): Promise<string | null> {
  return new Promise(resolve => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const current: InFlight = {
      settle: finish,
      arm: ms => {
        clearTimeout(timer);
        timer = setTimeout(() => finish(null), ms);
      },
    };
    function finish(token: string | null) {
      if (inFlight !== current) return;
      inFlight = null;
      clearTimeout(timer);
      if (prompt) showPrompt(prompt, 'idle');
      resolve(token);
    }
    inFlight = current;
    current.arm(TOKEN_TIMEOUT_MS);
    prompt ??= createPrompt();
    showPrompt(prompt, 'invisible');

    if (widgetId === undefined) {
      widgetId = turnstile.render(prompt.slot, {
        sitekey: EXPO_PUBLIC_TURNSTILE_SITE_KEY,
        execution: 'execute',
        appearance: 'interaction-only',
        // The app is dark only; on the prompt's dark card a light widget glares.
        theme: 'dark',
        callback: (token: string) => inFlight?.settle(token),
        'error-callback': () => {
          inFlight?.settle(null);
          // Handled: don't let Turnstile throw it to the console.
          return true;
        },
        'expired-callback': () => inFlight?.settle(null),
        'timeout-callback': () => inFlight?.settle(null),
        // Cloudflare wants the person to tick the box: say so, and wait longer.
        'before-interactive-callback': () => {
          if (!inFlight) return;
          if (prompt) showPrompt(prompt, 'asking');
          inFlight.arm(INTERACTIVE_TIMEOUT_MS);
        },
      });
      if (widgetId === undefined) {
        finish(null);
        return;
      }
    } else {
      // The last token was spent; a new challenge needs a reset first.
      turnstile.reset(widgetId);
    }
    turnstile.execute(widgetId);
  });
}

/**
 * Native starts App Check at launch. The web loads Cloudflare's script only on
 * screens that make protected requests (prefetchBotProtection), not on every
 * visit.
 */
export function startBotProtection() {}

/**
 * Load the Turnstile script as a screen that makes protected requests opens, so
 * the first request doesn't wait for the download. Tokens are single-use and
 * short-lived, so none is solved ahead of time.
 */
export function prefetchBotProtection() {
  if (!EXPO_PUBLIC_TURNSTILE_SITE_KEY || typeof window === 'undefined') return;
  // A failed load is retried by the request that needs it.
  loadTurnstile().catch(() => {});
}

/** Headers proving this request comes from a real browser; `{}` when that can't be shown. */
export async function getBotProtectionHeaders(): Promise<Record<string, string>> {
  if (!EXPO_PUBLIC_TURNSTILE_SITE_KEY || typeof window === 'undefined') return {};

  const run = queue
    .then(async () => solve(await loadTurnstile()))
    .catch(error => {
      console.warn('[botProtection] Turnstile unavailable:', error);
      return null;
    });
  queue = run;
  const token = await run;
  return token ? { [TURNSTILE_HEADER]: token } : {};
}

/** Test seam: forget the loaded script and rendered widget. */
export function resetBotProtectionForTests() {
  scriptLoading = null;
  widgetId = undefined;
  prompt = undefined;
  inFlight = null;
  queue = Promise.resolve();
}
