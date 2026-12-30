import { loadTracking } from './leave';

const whenIdle = (run: () => void) =>
  'requestIdleCallback' in window
    ? window.requestIdleCallback(run, { timeout: 3000 })
    : setTimeout(run, 1500);

const prepareNext = () =>
  whenIdle(() => {
    void loadTracking();

    // "Get API key" opens the app: have it here by then, unless data is dear.
    const { connection } = navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    if (connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '')) return;
    const { scripts = [] } = window.__SOLID_APP__ ?? {};
    for (const href of scripts) {
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.as = 'script';
      link.href = href;
      document.head.append(link);
    }
  });

export const prepareApp = () => {
  if (document.readyState === 'complete') prepareNext();
  else window.addEventListener('load', prepareNext);
};
