/**
 * Leaving for the app is a page load, which drops whatever isn't sent or stored
 * yet. So the ad they came from and the button they pressed go first, for as
 * long as someone can be kept waiting; if that isn't enough, or an ad blocker
 * is in the way, the ad's parameters go along in the address instead.
 */
const PATIENCE_MS = 1500;
/** For an event of Firebase's, which an ad blocker may keep from ever being sent. */
const COUNTED_PATIENCE_MS = 500;
/** Said by the page to itself, not by the ad. */
const OWN = ['section', 'view', 'credits'];

type Track = (event: string, params?: Record<string, unknown>) => void;
interface Tracker {
  track: Track;
  flush: () => Promise<unknown>;
}

let tracker: Promise<Tracker | null> | null = null;
let waiting: Parameters<Track>[] = [];

export const loadTracking = (): Promise<Tracker | null> =>
  (tracker ??= import('./tracking')
    .then(({ start }) => start())
    .then(started => {
      waiting.forEach(event => started.track(...event));
      waiting = [];
      sending = started.track;
      return started;
    })
    .catch(() => null));

let sending: Track | null = null;
export const track: Track = (...event) => (sending ? sending(...event) : void waiting.push(event));

const withAd = (href: string) => {
  const url = new URL(href, window.location.origin);
  new URLSearchParams(window.location.search).forEach((value, name) => {
    if (!OWN.includes(name) && !url.searchParams.has(name)) url.searchParams.set(name, value);
  });
  return url.href;
};

export const leave = async (href: string, replace = false, counted?: Promise<unknown>) => {
  const countedOrLate =
    counted &&
    Promise.race([counted, new Promise(resolve => setTimeout(resolve, COUNTED_PATIENCE_MS))]);
  const sent = await Promise.race([
    loadTracking().then(async started => {
      await started?.flush();
      return !!started;
    }),
    new Promise<false>(resolve => setTimeout(() => resolve(false), PATIENCE_MS)),
  ]).catch(() => false);
  await countedOrLate;
  const to = sent ? href : withAd(href);
  if (replace) window.location.replace(to);
  else window.location.assign(to);
};

/** Put the app itself on this address, for what the landing page doesn't do. */
export const openApp = (view: string) => {
  const url = new URL(window.location.href);
  url.searchParams.set('view', view);
  window.location.assign(url.href);
};
