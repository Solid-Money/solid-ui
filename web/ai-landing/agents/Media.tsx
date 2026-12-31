import { ModelId } from '@/web/ai-landing/savings/Catalog';
import { rate, spendOptions } from '@/web/ai-landing/savings/prices';

import { type Media, mediaRate, mediaUnits } from './models';

import type { AiApiModel } from '@/lib/types/ai-api';

export function MediaIntro({
  kind,
  spend,
  setSpend,
}: {
  kind: Media;
  spend: number;
  setSpend: (n: number) => void;
}) {
  const { label, description } = mediaUnits[kind];
  return (
    <div className="intro">
      <div>
        <h2>What would it cost?</h2>
        <p>{description}</p>
      </div>
      <div className="presets" role="group" aria-label={label}>
        <span>{label}</span>
        <div>
          {spendOptions.map((n, i) => (
            <button type="button" key={n} aria-pressed={n === spend} onClick={() => setSpend(n)}>
              {kind === 'audio' ? ['100K', '1M', '10M'][i] : n.toLocaleString('en-US')}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function mediaAmount(n: number) {
  return n > 0 && n < 1e-8 ? '<$0.00000001' : rate(n);
}

export function MediaRows({
  kind,
  models,
  spend,
}: {
  kind: Media;
  models: AiApiModel[];
  spend: number;
}) {
  const volume = kind === 'audio' ? spend / 1000 : spend;
  const per = mediaUnits[kind].per;
  const offers = models
    .flatMap(model => {
      const quote = mediaRate(kind, model);
      return quote ? [{ model, ...quote }] : [];
    })
    .slice(0, 7);
  return (
    <>
      <div className="media-row media-head">
        <span>Model and ID</span>
        <span>Price per {per}</span>
        <span className="green">Solid / month</span>
      </div>
      <ul aria-live="polite">
        {offers.map(({ model, price, variable }) => {
          const prefix = variable ? 'From ' : '';
          return (
            <li className="media-row" key={model.id}>
              <div>
                <strong>{model.name}</strong>
                <ModelId id={model.id} />
              </div>
              <span>
                <small className="mobile">Per {per}</small>
                {prefix}
                {mediaAmount(price)}
              </span>
              <strong className="green">
                <small className="mobile">Solid / mo</small>
                {prefix}
                {mediaAmount(price * volume)}
              </strong>
            </li>
          );
        })}
        {!offers.length && (
          <li className="empty">See the catalog for prices by model and settings.</li>
        )}
      </ul>
    </>
  );
}

export function mediaNote(kind: Media) {
  return {
    image: 'Estimates use the starting price per image.',
    video: 'Starting rates vary by resolution and video settings.',
    audio: 'Rates are per million input characters, including spaces.',
  }[kind];
}
