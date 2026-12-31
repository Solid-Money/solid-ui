import { art, logos } from './art';
import { Help } from './Help';
import {
  differenceLabel,
  dollars,
  monthly,
  openFamilies,
  type Quote,
  rate,
  spendOptions,
} from './prices';

import type { ReactNode } from 'react';

function Model({ quote }: { quote: Quote }) {
  const { family, model } = quote;
  return (
    <span className="model">
      <img src={logos[family]} alt="" />
      {model.name}
    </span>
  );
}

export function Highlights({
  quotes,
  loading,
  onSelect,
}: {
  quotes: Quote[];
  loading: boolean;
  onSelect?: () => void;
}) {
  if (!quotes.length && !loading) return null;
  return (
    <div className="band">
      <div className="wrap highlights">
        <a className="mobile" href="#savings" onClick={onSelect}>
          Savings vs OpenRouter
          <img src={art.right} alt="" />
        </a>
        {!quotes.length &&
          openFamilies.map(name => (
            <div className="highlight" key={name} aria-hidden="true">
              <span className="model">
                <img src={logos[name]} alt="" />
                {name}
              </span>
              <strong>—</strong>
            </div>
          ))}
        {quotes.map(quote => (
          <a key={quote.model.id} href="#savings" className="highlight" onClick={onSelect}>
            <Model quote={quote} />
            <strong className={quote.percent < 0 ? 'higher' : ''}>
              {differenceLabel(quote.percent)}
            </strong>
          </a>
        ))}
      </div>
    </div>
  );
}

function Comparison({ quote, spend, compact }: { quote: Quote; spend: number; compact: boolean }) {
  const { model, percent } = quote;
  const { cost, difference } = monthly(quote, spend);
  return (
    <li className="comparison">
      <Model quote={quote} />
      <span className="rates">
        {compact && <small className="mobile">In / out per 1M</small>}
        <span>
          {rate(model.inputUsdPerMTok)}
          {!compact && <span className="mobile"> input</span>}
        </span>
        <span className="mobile"> / </span>
        <span>
          {rate(model.outputUsdPerMTok)}
          {!compact && <span className="mobile"> output per 1M tokens</span>}
        </span>
        {!compact && (
          <span className="mobile">
            <Help label={`About ${model.name} rates`}>
              {`Input is what you send. Output is the reply. We estimate four input tokens for every output token. Model ID · ${model.id}`}
            </Help>
          </span>
        )}
      </span>
      <span className="cost">
        <small className="mobile">{compact ? 'Solid / mo' : 'Solid per month'}</small>
        {dollars(cost)}
      </span>
      <strong className={percent < 0 ? 'difference higher' : 'difference'}>
        <small className="mobile">
          {compact
            ? percent < 0
              ? 'Extra / mo'
              : 'Save / mo'
            : percent < 0
              ? 'Additional cost'
              : 'You save'}
        </small>
        <span className="desktop">{difference < 0 ? '−' : ''}</span>
        {dollars(Math.abs(difference))}
      </strong>
      <span className={percent < 0 ? 'higher relative' : 'relative'}>
        <span className="rail" aria-hidden="true">
          <span style={{ width: Math.min(100, Math.abs(percent)) + '%' }} />
        </span>
        {differenceLabel(percent)}
      </span>
    </li>
  );
}

type Props = {
  featured: Quote[];
  updatedAt?: string;
  loading: boolean;
  retry: () => void;
  spend: number;
  setSpend: (amount: number) => void;
  openModels: () => void;
  tabs?: ReactNode;
  alternative?: { intro: ReactNode; results: ReactNode; note: string };
  bonus?: boolean;
};

export function Calculator({
  featured,
  updatedAt,
  loading,
  retry,
  spend,
  setSpend,
  openModels,
  tabs,
  alternative,
  bonus,
}: Props) {
  const date =
    updatedAt &&
    new Date(updatedAt).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  return (
    <section className="wrap calculator" id="savings">
      {alternative?.intro ?? (
        <div className="intro">
          <div>
            <h2>What would you save?</h2>
            <p>
              Choose your monthly OpenRouter spend to see what the same usage would cost on Solid
              {tabs ? (
                <span className="desktop">, one model at a time</span>
              ) : (
                ', one model at a time'
              )}
              .
            </p>
          </div>
          <div className="presets" role="group" aria-labelledby="spend">
            <span id="spend">Monthly spend on OpenRouter</span>
            <Help label="How to choose your spend">
              Use your monthly OpenRouter API spend. Leave out ChatGPT and Claude subscriptions.
              Each row uses the full amount, so don’t add the rows together.
            </Help>
            <div>
              {spendOptions.map(amount => (
                <button
                  type="button"
                  key={amount}
                  aria-pressed={amount === spend}
                  onClick={() => setSpend(amount)}
                >
                  {dollars(amount, 0)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {featured.length || tabs ? (
        <div className="results">
          {tabs}
          {alternative?.results ?? (
            <>
              <div className="columns">
                <span>
                  Model
                  <Help label="How models are selected">
                    We show popular open models and, when available, the Claude and GPT versions in
                    Solid’s setup guides. Each row compares the same model on both services.
                  </Help>
                </span>
                <span>
                  Input / 1M
                  <Help label="What are input tokens?">
                    Solid’s price for one million uncached tokens you send, including your prompt,
                    instructions and conversation history.
                  </Help>
                </span>
                <span>
                  Output / 1M
                  <Help label="What are output tokens?">
                    Solid’s price for one million tokens the model generates. Longer replies
                    generally use more output tokens.
                  </Help>
                </span>
                <span>
                  Solid<span className="period"> / month</span>
                  <Help label="How monthly cost is calculated">
                    We price the same usage on both services, assuming four input tokens for every
                    output token. Longer replies can change your savings.
                  </Help>
                </span>
                <span>
                  You save<span className="period"> / month</span>
                  <Help label="How savings are calculated">
                    Your selected OpenRouter spend minus the estimated Solid cost. A negative number
                    means Solid costs more for that model. Fees are excluded.
                  </Help>
                </span>
                <span>vs OpenRouter</span>
              </div>
              <ul
                id="comparisons"
                aria-label={`Monthly estimates for ${dollars(spend, 0)} on OpenRouter`}
                aria-live="polite"
              >
                {!featured.length && (
                  <li className="empty">See all models and prices for current rates.</li>
                )}
                {featured.map(q => (
                  <Comparison compact={!!tabs} quote={q} spend={spend} key={q.model.id} />
                ))}
              </ul>
            </>
          )}
        </div>
      ) : (
        <p role="status" className={loading ? 'waiting' : undefined}>
          {loading ? (
            'Getting current prices…'
          ) : (
            <>
              Current comparisons are unavailable.{' '}
              <button className="green" type="button" onClick={retry}>
                Try again
              </button>
            </>
          )}
        </p>
      )}
      <div className="method">
        <button
          className="cta show-catalog"
          type="button"
          onClick={openModels}
          aria-haspopup="dialog"
        >
          See all models and prices <img alt="" src={art.right} />
        </button>
        {alternative ? (
          <p>
            {alternative.note} Rates as of {date}.{bonus && ' The $5 bonus is excluded.'}
          </p>
        ) : (
          featured.length > 0 && (
            <p>
              Estimates use 4 uncached input tokens per output token and {date} rates.{' '}
              {bonus
                ? 'The $5 bonus is excluded.'
                : 'Savings vary by model and usage. Prices exclude fees and can change.'}
            </p>
          )
        )}
      </div>
    </section>
  );
}
