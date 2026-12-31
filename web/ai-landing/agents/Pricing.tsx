import { type ReactNode, useState } from 'react';

import { aiApiModelIsFree } from '@/components/AiApi/aiApiFormat';
import { searchModels, tokenPrice } from '@/components/AiApi/aiApiPage';
import { modelBrand } from '@/components/AiApi/modelBrand';
import { logos } from '@/web/ai-landing/savings/art';
import { ModelId, UnitRates } from '@/web/ai-landing/savings/Catalog';
import { catalogComparison, differenceLabel, familyOf } from '@/web/ai-landing/savings/prices';

import { Dialog, ModelTypes, type TypeSelection } from './Controls';
import { mediaAmount } from './Media';
import { mediaRate, mediaUnits } from './models';

import type { AiApiModel } from '@/lib/types/ai-api';

function PriceRow({ model, mixed }: { model: AiApiModel; mixed: boolean }) {
  const family = familyOf(model);
  const icon = family
    ? logos[family]
    : (modelBrand(model.id) ?? modelBrand(model.name) ?? model.logoUrl);
  const [failed, setFailed] = useState(false);
  const estimate = catalogComparison(model);
  const comparison = estimate?.source === 'OpenRouter' ? estimate.percent : undefined;
  const kind = model.serviceKind;
  if (kind && kind !== 'decision') {
    const quote = mixed ? undefined : mediaRate(kind, model);
    return (
      <li className="media-price">
        <div>
          <strong>{model.name}</strong>
          <ModelId id={model.id} />
        </div>
        {quote ? (
          <strong className="green">
            {quote.variable ? 'From ' : ''}
            {mediaAmount(quote.price)}
          </strong>
        ) : (
          <UnitRates model={model} />
        )}
      </li>
    );
  }
  return (
    <li className="price-row">
      <div className="catalog-name">
        <span className="price-logo" aria-hidden="true">
          {icon && !failed ? (
            <img alt="" src={String(icon)} loading="lazy" onError={() => setFailed(true)} />
          ) : (
            model.name[0]
          )}
        </span>
        <div>
          <strong>{model.name}</strong>
          <ModelId id={model.id} />
        </div>
      </div>
      {aiApiModelIsFree(model) ? (
        <span className="unit-rate green">Free</span>
      ) : (
        <>
          <span>
            <small>Input / 1M</small>
            {tokenPrice(model.inputUsdPerMTok)}
          </span>
          <span>
            <small>Output / 1M</small>
            {tokenPrice(model.outputUsdPerMTok)}
          </span>
        </>
      )}
      <strong
        className={
          comparison == null || comparison === 0 ? '' : comparison > 0 ? 'green' : 'higher'
        }
      >
        {comparison == null ? (
          <span aria-label="No comparison">—</span>
        ) : (
          differenceLabel(comparison)
        )}
      </strong>
    </li>
  );
}

type Props = TypeSelection & {
  onClose: () => void;
  updatedAt?: string;
  loading: boolean;
  retry: () => void;
  action: ReactNode;
};

export function Pricing({
  groups,
  value,
  onChange,
  onClose,
  updatedAt,
  loading,
  retry,
  action,
}: Props) {
  const [query, setQuery] = useState('');
  const models = groups[value];
  const results = searchModels(models, query);
  const media = value === 'text' || value === 'decision' ? null : value;
  // A video model may charge per generation instead of per second. In a mixed
  // catalog let each row name its own unit, including when a search is active.
  const mixed = !!media && models.some(model => !mediaRate(media, model));
  const unit = media && !mixed ? mediaUnits[media].per : null;
  return (
    <Dialog className="pricing-dialog" labelledBy="prices-title" onClose={onClose}>
      <h2 id="prices-title">Models and prices</h2>
      <div className="prices-tools">
        <ModelTypes
          groups={groups}
          value={value}
          onChange={kind => {
            setQuery('');
            onChange(kind);
          }}
        />
        <input
          aria-label="Search models"
          placeholder="Search models"
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
      </div>
      {media ? (
        <div className="media-price price-labels">
          <span>
            Model<span className="desktop"> and ID</span>
          </span>
          <span>{unit ? 'Price per ' + unit : 'Unit rates'}</span>
        </div>
      ) : (
        <div className="price-row price-labels">
          <span>
            Model<span className="desktop"> and ID</span>
            <span className="mobile"> · per 1M tokens</span>
          </span>
          <span>Input / 1M</span>
          <span>Output / 1M</span>
          <span>vs OpenRouter</span>
        </div>
      )}
      <div
        className="catalog-scroll"
        tabIndex={0}
        role="region"
        aria-label="Model prices"
        key={value + query}
      >
        {!models.length ? (
          <p className="empty" role="status">
            {loading ? (
              'Getting current prices…'
            ) : (
              <>
                Prices are unavailable.{' '}
                <button type="button" className="green" onClick={retry}>
                  Try again
                </button>
              </>
            )}
          </p>
        ) : !results.length ? (
          <p className="empty" role="status">
            No matches.{' '}
            <button type="button" className="green" onClick={() => setQuery('')}>
              Clear search
            </button>
          </p>
        ) : (
          <ul>
            {results.map(m => (
              <PriceRow key={m.id} model={m} mixed={mixed} />
            ))}
          </ul>
        )}
      </div>
      <div className="prices-footer">
        <p>
          {updatedAt &&
            new Date(updatedAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
              timeZone: 'UTC',
            })}{' '}
          {mixed
            ? '· Rates in USD'
            : unit
              ? '· USD per ' + unit
              : '· 4 input tokens per output token'}
        </p>
        {action}
      </div>
    </Dialog>
  );
}
