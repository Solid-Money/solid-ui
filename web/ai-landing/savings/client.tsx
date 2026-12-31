import { createRoot } from 'react-dom/client';

import { prepareApp } from '@/web/ai-landing/prepareApp';

import { SavingsPage } from './SavingsPage';

const root = document.getElementById('root');
if (root) createRoot(root).render(<SavingsPage />);
prepareApp();
