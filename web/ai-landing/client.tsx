import { createRoot } from 'react-dom/client';

import { Landing } from './main';
import { startTracking } from './shims/app';

// Drawn anew rather than hydrated: the HTML has both layouts, and CSS shows one.
const start = () => {
  const root = document.getElementById('root');
  if (root) createRoot(root).render(<Landing />);
};

const whenIdle = (run: () => void) =>
  'requestIdleCallback' in window
    ? window.requestIdleCallback(run, { timeout: 3000 })
    : setTimeout(run, 1500);

const prepareNext = () =>
  whenIdle(() => {
    void import('./tracking').then(({ start }) => start(startTracking)).catch(() => undefined);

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

start();
if (document.readyState === 'complete') prepareNext();
else window.addEventListener('load', prepareNext);
