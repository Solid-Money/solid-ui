import { useEffect, useRef, useState } from 'react';

import { aiApiModelIsFree } from '@/components/AiApi/aiApiFormat';
import {
  chargedPair,
  searchModels,
  tokenPriceColumns,
  unitPriceLabel,
} from '@/components/AiApi/aiApiPage';
import { modelBrand, modelMaker } from '@/components/AiApi/modelBrand';

import { Help } from './Help';
import { catalogComparison, differenceLabel, dollars, monthly, spendOptions } from './prices';

import type { AiApiModel } from '@/lib/types/ai-api';

const categories = ['All', 'Text', 'Image', 'Video', 'Audio', 'Decision', 'Free'] as const;
type Category = (typeof categories)[number];

function matches(model: AiApiModel, category: Category) {
  if (category === 'All') return true;
  if (category === 'Free') return aiApiModelIsFree(model);
  return (model.serviceKind ?? 'text') === category.toLowerCase();
}

export function ModelId({ id }: { id: string }) {
  const [feedback, setFeedback] = useState('');
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(''), 2200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setFeedback('Copied');
    } catch {
      setFeedback('Select the ID to copy');
    }
  }
  return (
    <span className="catalog-id">
      <span>{id}</span>
      <button type="button" onClick={copy} aria-label={'Copy model ID ' + id} title="Copy model ID">
        <svg
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.35"
          aria-hidden="true"
        >
          <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.6" />
          <path d="M3 10.5A1.5 1.5 0 0 1 1.5 9V3A1.5 1.5 0 0 1 3 1.5h6A1.5 1.5 0 0 1 10.5 3" />
        </svg>
      </button>
      <span role="status">{feedback}</span>
    </span>
  );
}

export function UnitRates({ model }: { model: AiApiModel }) {
  const prices = model.unitPrices ?? [];
  if (prices.length <= 1) return <span className="unit-rate">{chargedPair(model)}</span>;
  return (
    <details className="unit-rate">
      <summary>
        {chargedPair(model)} · {prices.length} rates
      </summary>
      {prices.map((price, i) => {
        const variant = Object.entries(price.match ?? {})
          .filter(([key]) => key !== 'model')
          .map(([key, value]) => key.replaceAll('_', ' ') + ' ' + value)
          .join(', ');
        return (
          <div key={i}>
            {variant || 'Base rate'} · {unitPriceLabel(price)}
          </div>
        );
      })}
    </details>
  );
}

const labels = ['Input', 'Cached', 'Output'];
function SavingsCell({ model, spend }: { model: AiApiModel; spend: number }) {
  const estimate = catalogComparison(model);
  if (!estimate)
    return (
      <span className="row-saving unavailable">
        {aiApiModelIsFree(model) ? '—' : 'No comparison'}
      </span>
    );
  const { difference } = monthly(estimate, spend);
  return (
    <span className="row-saving">
      <strong className={difference > 0 ? 'green' : difference < 0 ? 'higher' : ''}>
        {difference === 0
          ? differenceLabel(estimate.percent)
          : (difference > 0 ? 'Save ' : 'Pay ') +
            dollars(Math.abs(difference)) +
            (difference < 0 ? ' more' : '')}
      </strong>
      <small>
        {difference !== 0 && differenceLabel(estimate.percent) + ' '}vs {estimate.source}
      </small>
    </span>
  );
}

function Listing({ model, spend }: { model: AiApiModel; spend: number }) {
  const [failed, setFailed] = useState(false);
  const brand = modelBrand(model.id) ?? modelBrand(model.name) ?? modelBrand(model.provider ?? '');
  const image = brand ? String(brand) : model.logoUrl;
  const kind = model.serviceKind ?? 'text';
  const media = kind !== 'text' && kind !== 'decision';
  return (
    <li className="catalog-row">
      <div className="catalog-name">
        <span className="maker" aria-hidden="true">
          {image && !failed ? (
            <img loading="lazy" src={image} onError={() => setFailed(true)} alt="" />
          ) : (
            (modelMaker(model) || model.name).slice(0, 1)
          )}
        </span>
        <div>
          <strong>{model.name}</strong>
          <ModelId id={model.id} />
        </div>
      </div>
      <span className="model-kind">{kind}</span>
      {media ? (
        <UnitRates model={model} />
      ) : aiApiModelIsFree(model) ? (
        <span className="unit-rate green">Free</span>
      ) : (
        tokenPriceColumns(model).map((value, i) => (
          <span key={labels[i]} className="catalog-rate">
            <small>{labels[i]}</small>
            {value}
          </span>
        ))
      )}
      <SavingsCell model={model} spend={spend} />
    </li>
  );
}

type Props = {
  models: AiApiModel[];
  updatedAt?: string;
  loading: boolean;
  retry: () => void;
  onClose: () => void;
  spend: number;
  setSpend: (amount: number) => void;
};

export function Catalog({ models, updatedAt, loading, retry, onClose, spend, setSpend }: Props) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Category>('All');
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const options = categories.filter(label => models.some(m => matches(m, label)));
  const active = options.includes(selected) ? selected : 'All';
  const results = searchModels(models, query).filter(m => matches(m, active));
  const available = models.length > 0;
  const hasTokenRates = results.some(
    m => (!m.serviceKind || m.serviceKind === 'decision') && !aiApiModelIsFree(m),
  );
  const stamp = updatedAt && new Date(updatedAt).toISOString().slice(11, 16);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = 'hidden';
    el.showModal();
    return () => {
      root.style.overflow = before;
    };
  }, []);
  useEffect(() => {
    list.current?.scrollTo(0, 0);
  }, [query, active]);

  return (
    <dialog
      className="catalog"
      ref={dialog}
      onClose={onClose}
      aria-labelledby="models-title"
      onClick={e => {
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      <div className="catalog-shell">
        <div className="catalog-intro">
          <div>
            <h2 id="models-title">Models and prices</h2>
            {available && (
              <p>
                {models.length} live models · Updated <time dateTime={updatedAt}>{stamp} UTC</time>
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close models and prices"
            className="close-catalog"
            onClick={() => dialog.current?.close()}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M4 4L16 16M16 4L4 16" />
            </svg>
          </button>
        </div>
        {!available ? (
          <p role="status">
            {loading ? (
              'Loading models…'
            ) : (
              <>
                Current models are unavailable.{' '}
                <button type="button" className="green" onClick={retry}>
                  Reload models
                </button>
              </>
            )}
          </p>
        ) : (
          <>
            <div className="catalog-controls">
              <label className="catalog-search">
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 20 20"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="8.5" cy="8.5" r="6.25" />
                  <path d="M13 13L18 18" />
                </svg>
                <input
                  type="search"
                  aria-label="Search models"
                  placeholder="Model, provider or ID"
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                />
              </label>
              <label className="catalog-spend">
                <span>Monthly spend</span>
                <select value={spend} onChange={event => setSpend(Number(event.target.value))}>
                  {spendOptions.map(amount => (
                    <option key={amount} value={amount}>
                      {dollars(amount, 0)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="categories" role="group" aria-label="Filter models">
              {options.map(label => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={label === active}
                  onClick={() => setSelected(label)}
                >
                  {label}
                </button>
              ))}
            </div>
            {results.length > 0 ? (
              <>
                <div className="catalog-row catalog-head">
                  <span>Model</span>
                  <span className="model-kind">Type</span>
                  {hasTokenRates ? (
                    <>
                      <span>
                        Input / 1M
                        <Help label="About input prices">
                          Solid’s price for a million tokens you send to the model, before any
                          caching discount.
                        </Help>
                      </span>
                      <span>
                        Cached / 1M
                        <Help label="What is cached input?">
                          Some models charge less for repeated parts of your prompt. A dash means
                          there’s no separate cached input rate listed.
                        </Help>
                      </span>
                      <span>
                        Output / 1M
                        <Help label="About output prices">
                          Solid’s price for a million tokens the model generates in response to your
                          requests.
                        </Help>
                      </span>
                    </>
                  ) : (
                    <span className="unit-rate">Solid price</span>
                  )}
                  <span>
                    Monthly savings
                    <Help label="About monthly savings">
                      Each row assumes you spend the selected amount on that model at the named
                      provider. Text estimates use four input tokens per reply token. Media uses
                      matching units. Fees are excluded.
                    </Help>
                  </span>
                </div>
                <p className="catalog-note">
                  {hasTokenRates ? 'Prices per 1M tokens · ' : ''}Monthly savings
                  <Help label="About prices and savings">
                    We compare your monthly spend at the named provider with the same usage on
                    Solid. Text estimates use four input tokens per output token. Fees are excluded.
                  </Help>
                </p>
                <div
                  ref={list}
                  className="catalog-scroll"
                  tabIndex={0}
                  role="region"
                  aria-label="Model prices and savings"
                >
                  <ul id="model-list">
                    {results.map(model => (
                      <Listing key={model.id} model={model} spend={spend} />
                    ))}
                  </ul>
                </div>
                <div className="catalog-foot">
                  <span role="status">
                    {results.length} {results.length === 1 ? 'model' : 'models'}
                  </span>
                  <span>‘No comparison’ means no matching rate.</span>
                </div>
              </>
            ) : (
              <p role="status">
                No models match.{' '}
                <button
                  type="button"
                  className="green"
                  onClick={() => {
                    setQuery('');
                    setSelected('All');
                  }}
                >
                  Clear filters
                </button>
              </p>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
