/** Run by the build: the page as it is before the prices load, for each layout. */
import { renderToString } from 'react-dom/server';

import { Landing } from './main';
import { SavingsPage } from './savings/SavingsPage';
import { drawAtWidth } from './shims/react-native';

export const draw = (width: number) => {
  drawAtWidth(width);
  return renderToString(<Landing />);
};

export const drawSavings = () => renderToString(<SavingsPage />);

export { skillMarkdown, skillPath } from './agents/skill';
