import { createRoot } from 'react-dom/client';

import { prepareApp } from '@/web/ai-landing/prepareApp';

import { AgentPage } from './AgentPage';

const root = document.getElementById('root');
if (root) createRoot(root).render(<AgentPage />);
prepareApp();
