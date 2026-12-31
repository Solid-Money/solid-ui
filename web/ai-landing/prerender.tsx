/** Run by the build: the page as it is before the prices load, for each layout. */
import { renderToString } from 'react-dom/server';

import { AgentPage } from './agents/AgentPage';
import { Landing } from './main';
import { SavingsPage } from './savings/SavingsPage';
import { drawAtWidth } from './shims/react-native';

export const draw = (width: number) => {
  drawAtWidth(width);
  return renderToString(<Landing />);
};

export const drawSavings = () => renderToString(<SavingsPage />);

export const drawAgents = () => renderToString(<AgentPage />);

export { skillMarkdown, skillPath } from './agents/skill';
