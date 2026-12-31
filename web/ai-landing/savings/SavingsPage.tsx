import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useAiKeyFirstPage } from '@/components/AiApi/keyFirst/useAiKeyFirstPage';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { aiApiAdSource, campaignForAiKey } from '@/lib/aiApiAttribution';
import { useBrowserAiKey } from '@/lib/aiKeyBrowser';
import { pushGetApiKeyClick } from '@/lib/gtm';
import { leave, track } from '@/web/ai-landing/leave';

import { AgentSetup, useAgentSetup } from './AgentSetup';
import { AntSeed } from './AntSeed';
import { art } from './art';
import { Calculator, Highlights } from './Calculator';
import { Catalog } from './Catalog';
import { Flight } from './Flight';
import { Guide, Questions } from './Guide';
import { dollars, openFamilies, percentLabel } from './prices';
import { useSavingsOffers } from './useSavingsOffers';

function Brand() {
  return (
    <a className="brand" href="#top">
      <img alt="" src={art.symbol} />
      <img alt="Solid" src={art.solid} />
    </a>
  );
}

function Savings() {
  const page = useAiKeyFirstPage();
  const secret = useBrowserAiKey();
  useEffect(() => {
    campaignForAiKey(undefined, aiApiAdSource(window.location.href));
  }, []);
  // Both buttons open the existing email flow unless this browser already holds a key.
  const enter = () =>
    void leave(String(secret ? path.AI_KEY_DASHBOARD : path.AI_KEY_ACCOUNT), !!secret);
  const getKey = () => {
    if (!secret) {
      track(TRACKING_EVENTS.AI_API_GET_KEY_PRESSED, { source: 'ai3', key_count: 0 });
      pushGetApiKeyClick();
    }
    enter();
  };
  const { featured, ranked, updatedAt } = useSavingsOffers(page.data);
  // Its section, and the links to it, only once the backend has it on.
  const agents = useAgentSetup();
  const [spend, setSpend] = useState(1000);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const openModels = () => setCatalogOpen(true);
  useEffect(() => {
    // Keep links to the former inline catalog working.
    const sync = () => setCatalogOpen(location.hash === '#models');
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  function closeModels() {
    if (location.hash === '#models')
      history.replaceState(history.state, '', location.pathname + location.search);
    setCatalogOpen(false);
  }
  const openQuotes = featured.filter(q => openFamilies.some(family => family === q.family));
  const best = openQuotes.filter(q => q.percent >= 0.5).sort((a, b) => b.percent - a.percent)[0];
  const names = ['DeepSeek', 'GLM', 'Kimi', 'MiniMax', 'Qwen'].filter(
    name => !openQuotes.length || openQuotes.some(quote => quote.family === name),
  );
  const models =
    names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
  const minimum = Math.min(
    ...page.optionsUsd.filter(amount => Number.isFinite(amount) && amount > 0),
  );
  const amount = Number.isFinite(minimum)
    ? dollars(minimum, Number.isInteger(minimum) ? 0 : 2)
    : null;
  const topUp = amount
    ? `Top up from ${amount}. No monthly fee.`
    : 'Pay as you go. No monthly fee.';
  const closed =
    !page.isLoading && (!page.canBuy || !page.data?.available || !page.data.models.length);
  const signIn = (
    <button type="button" onClick={enter}>
      {secret ? 'My key' : 'Sign in'}
    </button>
  );
  const action =
    closed && !secret ? (
      <button type="button" className="cta" onClick={page.retry}>
        Try again
      </button>
    ) : (
      <button type="button" className="cta" onClick={getKey}>
        Get API key
        <img src={art.arrow} alt="" />
      </button>
    );

  return (
    <>
      <header className="wrap" id="top">
        <Brand />
        <nav className="desktop" aria-label="Main">
          <a href="#savings">Savings calculator</a>
          <button type="button" onClick={openModels} aria-haspopup="dialog">
            Models
          </button>
          <a className="desktop" href="#antseed">
            AntSeed
          </a>
          {agents && <a href="#agent-setup">Agent setup</a>}
          <a href="#setup">How it works</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="account">
          {signIn}
          <div className="desktop">{action}</div>
          <button
            type="button"
            className="catalog-link"
            onClick={openModels}
            aria-haspopup="dialog"
          >
            Models
          </button>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="wrap">
            <Flight />
            <div className="pitch">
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
                on open models.
              </h1>
              <p>
                Run {models} with one prepaid API key. Compare your cost with OpenRouter for the
                same usage.
              </p>
              <div className="actions">
                {action}
                <a href="#savings">
                  <span className="desktop">Calculate savings</span>
                  <span className="mobile">See savings</span>
                  <img alt="" src={art.down} />
                </a>
              </div>
              <p className="terms">{topUp}</p>
              {agents && (
                <a className="agent-link" href="#agent-setup">
                  Set up your agent
                  <img alt="" src={art.down} />
                </a>
              )}
            </div>
          </div>
        </section>
        <Highlights quotes={openQuotes} loading={page.isLoading} />
        <Calculator
          {...{ featured, spend, setSpend, openModels }}
          loading={page.isLoading}
          retry={page.retry}
          updatedAt={updatedAt}
        />
        {catalogOpen && (
          <Catalog
            models={ranked}
            onClose={closeModels}
            {...{ spend, setSpend }}
            updatedAt={updatedAt}
            loading={page.isLoading}
            retry={page.retry}
          />
        )}
        <AntSeed />
        {agents && <AgentSetup agents={agents} action={action} />}
        <Guide quotes={openQuotes} action={action} />
        <Questions topUp={topUp} minimumBalance={page.data?.walletMinimumUsd} />
        <section className="closing">
          <img alt="" loading="lazy" src={art.valley} />
          <div className="wrap">
            <h2>{amount ? `Start with ${amount}.` : 'Get an API key.'}</h2>
            <p>One prepaid balance. No subscription.</p>
            {action}
          </div>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <nav aria-label="Footer">
          <a href="#savings">Savings</a>
          <button type="button" onClick={openModels} aria-haspopup="dialog">
            Models
          </button>
          <a className="desktop" href="#antseed">
            AntSeed
          </a>
          {agents && (
            <a className="desktop" href="#agent-setup">
              Agent setup
            </a>
          )}
          <a href="#setup">How it works</a>
          <a href="#faq">FAQ</a>
          <a className="desktop green" href="#top">
            Back to top
            <img src={art.back} alt="" />
          </a>
          <div className="mobile green">{signIn}</div>
        </nav>
      </footer>
      {closed && !secret && (
        <div role="alert">
          {page.failed ? 'We couldn’t load the offer.' : 'New keys are unavailable right now.'}
          <button type="button" className="green" onClick={page.retry}>
            Try again
          </button>
        </div>
      )}
    </>
  );
}

export const SavingsPage = ({ client = new QueryClient() }: { client?: QueryClient }) => (
  <QueryClientProvider client={client}>
    <Savings />
  </QueryClientProvider>
);
