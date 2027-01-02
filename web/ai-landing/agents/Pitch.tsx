import { percentLabel, type Quote, rate } from '@/web/ai-landing/savings/prices';

import type { Topic } from './topic';

/** The headline, about what the ad was about. Every number comes from the live prices. */
export function Pitch({
  topic,
  quote,
  best,
  openNames,
}: {
  topic?: Topic;
  /** The ad's model, while it costs less than on OpenRouter. */
  quote?: Quote;
  best?: Quote;
  openNames: string[];
}) {
  if (quote) {
    const { model, percent } = quote;
    return (
      <>
        <h1>
          {model.name}
          <br />
          for <span className="green">{percentLabel(percent)} less</span>.
        </h1>
        <p>
          {rate(model.inputUsdPerMTok)} in and {rate(model.outputUsdPerMTok)} out per 1M tokens.
          <br className="desktop" /> OpenRouter charges {rate(model.openRouterInputUsdPerMTok!)} and{' '}
          {rate(model.openRouterOutputUsdPerMTok!)}.
        </p>
      </>
    );
  }
  if (topic === 'claude' || topic === 'gpt') {
    return (
      <>
        <h1>
          Use <span className="green">{topic === 'claude' ? 'Claude' : 'GPT'}</span>
          <br />
          with one API key.
        </h1>
        <p>
          Prepaid, with no monthly fee.
          <br className="desktop" /> Compare costs with OpenRouter.
        </p>
      </>
    );
  }
  const open = topic === 'open';
  return (
    <>
      <h1>
        {best ? (
          <>
            Save up to <span className="green">{percentLabel(best.percent)}</span>
          </>
        ) : (
          <>
            Compare <span className="green">costs</span>
          </>
        )}
        <br />
        {open ? 'on open models.' : 'on AI agent runs.'}
      </h1>
      <p>
        {open && openNames.length > 1
          ? `${openNames.slice(0, -1).join(', ')} and ${openNames[openNames.length - 1]} on one API key.`
          : 'One prepaid API key for open models, Claude and GPT.'}
        <br className="desktop" /> Compare costs with OpenRouter.
      </p>
    </>
  );
}
