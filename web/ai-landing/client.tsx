import { createRoot } from 'react-dom/client';

import { Landing } from './main';
import { prepareApp } from './prepareApp';

// Drawn anew rather than hydrated: the HTML has both layouts, and CSS shows one.
const start = () => {
  const root = document.getElementById('root');
  if (root) createRoot(root).render(<Landing />);
};

start();
prepareApp();
