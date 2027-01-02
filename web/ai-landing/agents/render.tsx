import { renderToString } from 'react-dom/server';

import { AgentPage } from './AgentPage';
import { priceClient, type Snapshot } from './snapshot';
import { adTopic } from './topic';

export { fetchSnapshot, pageSnapshot, priceCacheControl } from './server';

/** `ad` is the visitor's own text: it only picks one of our headlines and is never written out. */
export function renderAgents(template: string, snapshot?: Snapshot, ad?: unknown) {
  const client = priceClient(snapshot);
  const content = renderToString(<AgentPage client={client} topic={adTopic(ad)} />);
  const data =
    snapshot && client.getQueryData(['ai-api-public-pricing'])
      ? '<script type="application/json" id="ai4-prices">' +
        JSON.stringify(snapshot).replace(/</g, '\\u003c') +
        '</script>'
      : '';
  return template.replace('<!--ai4-->', () => content + data);
}
