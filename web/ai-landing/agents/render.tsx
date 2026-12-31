import { renderToString } from 'react-dom/server';

import { AgentPage } from './AgentPage';
import { priceClient, type Snapshot } from './snapshot';

export { fetchSnapshot, pageSnapshot, priceCacheControl } from './server';

export function renderAgents(template: string, snapshot?: Snapshot) {
  const client = priceClient(snapshot);
  const content = renderToString(<AgentPage client={client} />);
  const data =
    snapshot && client.getQueryData(['ai-api-public-pricing'])
      ? '<script type="application/json" id="ai4-prices">' +
        JSON.stringify(snapshot).replace(/</g, '\\u003c') +
        '</script>'
      : '';
  return template.replace('<!--ai4-->', () => content + data);
}
