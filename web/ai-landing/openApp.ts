/** Put the app itself on this address, for what the landing page doesn't do. */
export const openApp = (view: string) =>
  window.location.assign(`${window.location.pathname}?view=${encodeURIComponent(view)}`);
