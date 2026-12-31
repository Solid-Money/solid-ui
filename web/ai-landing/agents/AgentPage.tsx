import { type ReactNode, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AntSeed } from '@/web/ai-landing/savings/AntSeed';
import { art } from '@/web/ai-landing/savings/art';
import { Calculator, Highlights } from '@/web/ai-landing/savings/Calculator';
import { Flight } from '@/web/ai-landing/savings/Flight';
import { Faq } from '@/web/ai-landing/savings/Guide';
import { percentLabel } from '@/web/ai-landing/savings/prices';
import { Brand, useLanding } from '@/web/ai-landing/savings/useLanding';

import bonusIcon from './art/bonus.svg?url';
import gift from './art/gift.svg?url';
import next from './art/next.svg?url';
import { Dialog, ModelTypes } from './Controls';
import { MediaIntro, mediaNote, MediaRows } from './Media';
import { groupModels, hasFirstTopUpBonus, type Kind, types } from './models';
import { Pricing } from './Pricing';
import { Budgets, Setup } from './Setup';

function Offer({ action, onClose }: { action: ReactNode; onClose: () => void }) {
  return (
    <Dialog labelledBy="bonus-title" className="bonus-dialog" onClose={onClose}>
      <strong className="green">
        <img alt="" src={bonusIcon} />
        First top-up bonus
      </strong>
      <h2 id="bonus-title">
        Get <span className="green">$5 extra</span> in API credit
      </h2>
      <p>
        Make your first top-up of $25 or more. We’ll add the bonus once your payment goes through.
      </p>
      <dl>
        <div>
          <dt>You pay</dt>
          <dd>$25</dd>
        </div>
        <div className="green">
          <dt>Bonus credit</dt>
          <dd>+ $5</dd>
        </div>
        <div>
          <dt>API credit you get</dt>
          <dd>$30</dd>
        </div>
      </dl>
      <p>Once per eligible email account. API usage only. The bonus has no cash value.</p>
      {action}
    </Dialog>
  );
}

function Agents() {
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
  } = useLanding('ai4');
  const bonus = page.canBuy && !!page.data?.available && hasFirstTopUpBonus(page.offer);
  const [offerOpen, setOfferOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [selected, setFilter] = useState<Kind>('text');
  const featuredIds = new Set(featured.map(q => q.model.id));
  const groups = groupModels([
    ...featured.map(q => q.model),
    ...ranked.filter(m => !featuredIds.has(m.id)),
  ]);
  const value = groups[selected].length ? selected : (types.find(t => groups[t].length) ?? 'text');
  const options = { groups, value, onChange: setFilter };
  const media = value === 'image' || value === 'video' || value === 'audio' ? value : undefined;
  const details = () => setOfferOpen(true);
  const showSetup = () => setSetupOpen(true);

  return (
    <div id="top">
      {bonus && (
        <button type="button" aria-haspopup="dialog" className="offer-strip" onClick={details}>
          <img src={gift} alt="" />
          <span className="desktop">
            <strong>Get a $5 bonus</strong> on your first top-up of $25 or more
          </span>
          <span className="mobile">Get a $5 bonus on your first $25+ top-up</span>
          <strong className="desktop">Offer details</strong>
          <img src={next} alt="" />
        </button>
      )}
      <header className="wrap">
        <Brand />
        <nav className="desktop" aria-label="Main">
          <button type="button" aria-haspopup="dialog" onClick={showSetup}>
            Agent setup
          </button>
          <a href="#savings">Model pricing</a>
          <a href="#antseed">How it works</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="account">
          {signIn}
          {action}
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
                on AI agent runs.
              </h1>
              <p>
                One prepaid API key for open models, Claude and GPT.
                <br className="desktop" /> Compare costs with OpenRouter.
              </p>
              <Setup action={action} open={setupOpen && !catalogOpen} setOpen={setSetupOpen} />
            </div>
          </div>
        </section>
        <Highlights
          quotes={openQuotes}
          loading={page.isLoading}
          onSelect={() => setFilter('text')}
        />
        <Calculator
          {...{ spend, setSpend, updatedAt, openModels, bonus }}
          featured={value === 'text' ? featured : []}
          loading={page.isLoading}
          retry={page.retry}
          tabs={ranked.length ? <ModelTypes {...options} /> : undefined}
          alternative={
            media
              ? {
                  intro: <MediaIntro kind={media} spend={spend} setSpend={setSpend} />,
                  results: <MediaRows kind={media} spend={spend} models={groups[media]} />,
                  note: mediaNote(media),
                }
              : undefined
          }
        />
        <AntSeed>
          <p>
            When your agent works through a task, it can call the same model dozens of times. A
            lower price on each call adds up.
          </p>
          <p>
            On AntSeed, independent providers compete to run the model you choose. Solid checks
            their availability and track record, then picks the best price among reliable providers.
          </p>
          <p>You keep the same model, key and setup.</p>
        </AntSeed>
        <Budgets action={action} />
        <Faq
          heading="Before you start"
          items={[
            {
              question: 'Can I use my current agent?',
              answer:
                'Yes, if you can change the API endpoint and your agent accepts the OpenAI or Anthropic API format. Your Solid dashboard has setup instructions.',
            },
            {
              question: 'Do I need to install AntSeed?',
              answer:
                'No. Connect your agent to Solid with your API key. Solid handles provider selection and payment on AntSeed.',
            },
            {
              question: 'Can I limit what an agent spends?',
              answer:
                'Yes. Create a separate key for each agent and set a monthly limit for that key in your dashboard. All keys share one prepaid balance.',
            },
            {
              question: 'Will every model cost less?',
              answer:
                'No. Prices vary by model and by the mix of input and output tokens you use. Compare the same model and monthly spend in the calculator above.',
              link: { href: '#savings', label: 'Compare prices' },
            },
            ...(bonus
              ? [
                  {
                    question: 'How do I get the $5 bonus?',
                    answer:
                      'Make your first top-up of $25 or more. Once the payment goes through, you’ll get $5 extra in API credit. Once per eligible email account. The credit has no cash value.',
                  },
                ]
              : []),
            {
              question: 'How much do I need to start?',
              answer:
                topUp +
                ' Sign in with your email and choose Top up in your dashboard. Paid requests draw from your balance.',
            },
          ]}
        />
        <section className="closing">
          <img alt="" loading="lazy" src={art.valley} />
          <div className="wrap">
            {bonus ? (
              <>
                <h2>
                  Get <span className="green">$30</span> in API credit
                  <br className="desktop" /> for $25.
                </h2>
                <p>
                  Get $5 extra on your first top-up of $25 or more.
                  <br />
                  Once per eligible email account.
                </p>
              </>
            ) : (
              <>
                <h2>{amount ? 'Start with ' + amount + '.' : 'Get an API key.'}</h2>
                <p>One prepaid balance. No subscription.</p>
              </>
            )}
            <div className="actions">
              {action}
              {bonus && (
                <button type="button" aria-haspopup="dialog" onClick={details}>
                  Offer details
                </button>
              )}
            </div>
          </div>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <nav aria-label="Footer">
          <button type="button" aria-haspopup="dialog" onClick={showSetup}>
            Setup
          </button>
          <a href="#savings">Pricing</a>
          <a href="#faq">FAQ</a>
          <a className="green" href="#top">
            Back to top
          </a>
        </nav>
      </footer>
      {alert}
      {catalogOpen && (
        <Pricing
          {...options}
          {...{ action, updatedAt }}
          onClose={closeModels}
          loading={page.isLoading}
          retry={page.retry}
        />
      )}
      {bonus && offerOpen && !catalogOpen && (
        <Offer action={action} onClose={() => setOfferOpen(false)} />
      )}
    </div>
  );
}
export const AgentPage = ({ client = new QueryClient() }: { client?: QueryClient }) => (
  <QueryClientProvider client={client}>
    <Agents />
  </QueryClientProvider>
);
