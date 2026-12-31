import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AgentSetup, useAgentSetup } from './AgentSetup';
import { AntSeed } from './AntSeed';
import { art } from './art';
import { Calculator, Highlights } from './Calculator';
import { Catalog } from './Catalog';
import { Flight } from './Flight';
import { Guide, Questions } from './Guide';
import { percentLabel } from './prices';
import { Brand, useLanding } from './useLanding';

function Savings() {
  const {
    page,
    signIn,
    action,
    alert,
    featured,
    ranked,
    updatedAt,
    spend,
    setSpend,
    catalogOpen,
    openModels,
    closeModels,
    openQuotes,
    best,
    amount,
    topUp,
  } = useLanding('ai3');
  // Its section, and the links to it, only once the backend has it on.
  const agents = useAgentSetup();
  const names = ['DeepSeek', 'GLM', 'Kimi', 'MiniMax', 'Qwen'].filter(
    name => !openQuotes.length || openQuotes.some(quote => quote.family === name),
  );
  const models =
    names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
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
      {alert}
    </>
  );
}

export const SavingsPage = ({ client = new QueryClient() }: { client?: QueryClient }) => (
  <QueryClientProvider client={client}>
    <Savings />
  </QueryClientProvider>
);
