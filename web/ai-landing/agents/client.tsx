import { createRoot } from 'react-dom/client';

import { prepareApp } from '@/web/ai-landing/prepareApp';

import { AgentPage } from './AgentPage';
import { priceClient } from './snapshot';

function start() {
  const root = document.getElementById('root');
  if (!root) return;
  const seed = document.getElementById('ai4-prices')?.textContent;
  const client = priceClient(seed ? JSON.parse(seed) : undefined);
  createRoot(root).render(<AgentPage client={client} />);
  prepareApp();
}

// A cached module may arrive before the price data at the end of the document.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
  start();
}
