import { type ReactNode, useState } from 'react';

import { art } from './art';

export function AntSeed({ children }: { children?: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <section id="antseed" className="wrap network" aria-labelledby="network-title">
      <img
        className="leafcutters"
        alt=""
        src={art.leafcutters}
        loading="lazy"
        width="1536"
        height="1024"
      />
      <div>
        <h2 id="network-title">
          Powered by <span className="green">AntSeed</span>
        </h2>
        {children ?? (
          <>
            <p>
              AntSeed is a marketplace where independent providers compete on price to run the same
              AI models.
            </p>
            <p>
              You choose the model in your app. Solid compares rates from reliable providers and
              routes your requests. When we find a better price, we can switch providers without you
              changing your code or API key.
            </p>
            <button
              type="button"
              className="network-toggle green"
              aria-expanded={expanded}
              aria-controls="network-details"
              onClick={() => setExpanded(!expanded)}
            >
              <img alt="" src={art.antseed} />
              How Solid chooses a provider
              <img alt="" src={expanded ? art.minus : art.more} />
            </button>
            <div id="network-details" hidden={!expanded}>
              <p>
                Solid checks each provider’s availability, reputation and recent success rate. Only
                providers that pass all three checks qualify.
              </p>
              <p>
                For text models, we compare what each provider would charge for a million input
                tokens and a million output tokens. We pick the lowest total. You pay only for the
                tokens you use.
              </p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
