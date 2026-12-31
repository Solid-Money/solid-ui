import { type ReactNode, useState } from 'react';

import { art, logos } from './art';
import { dollars, type Quote } from './prices';

export function Guide({ quotes, action }: { quotes: Quote[]; action: ReactNode }) {
  const [chosen, setChosen] = useState('GLM');
  const current = quotes.find(q => q.family === chosen) ?? quotes[0];
  return (
    <section id="setup" className="band">
      <div className="wrap setup">
        <div className="steps">
          <h2>
            One key for all
            <br />
            your models.
          </h2>
          <ol>
            <li>Sign in by email, get your key and top up.</li>
            <li>Set the Solid base URL in your client.</li>
            <li>Switch models by changing the model ID.</li>
          </ol>
          <div className="desktop">{action}</div>
        </div>
        <div className="demo">
          <div className="demo-heading">
            Choose a model <small>Python example</small>
          </div>
          {current && (
            <div className="choices" role="group" aria-label="Choose an example model">
              {quotes.map(({ family }) => (
                <button
                  type="button"
                  key={family}
                  aria-label={family}
                  aria-pressed={family === current.family}
                  onClick={() => setChosen(family)}
                >
                  <img src={logos[family]} alt="" />
                  <span>{family}</span>
                </button>
              ))}
            </div>
          )}
          <pre>
            <code>
              <span>from openai import OpenAI</span>
              <span>
                {'client = OpenAI(\n    base_url=SOLID_BASE_URL,\n    api_key=SOLID_API_KEY\n)'}
              </span>
              {'client.chat.completions.create(\n'}
              <mark>
                {'    model="'}
                <b aria-live="polite">{current?.model.id ?? 'MODEL_ID'}</b>
                {'",'}
              </mark>
              {'    messages=messages\n)'}
            </code>
          </pre>
          <p>
            <img src={art.code} alt="" />
            Use the same key, balance and client for each model.
          </p>
        </div>
      </div>
    </section>
  );
}

export function Questions({ topUp, minimumBalance }: { topUp: string; minimumBalance?: number }) {
  const minimum =
    minimumBalance && minimumBalance > 0
      ? dollars(minimumBalance, Number.isInteger(minimumBalance) ? 0 : 2)
      : null;
  const items = [
    {
      question: 'What can I do with one Solid API key?',
      answer:
        'Connect your app once, then use one model for quick replies and another for detailed reports. To switch, change the model ID in your request. Both draw from the same prepaid balance.',
      link: { href: '#setup', label: 'See the code example' },
    },
    {
      question: 'Can I keep using my current tools?',
      answer:
        'Yes, if your tool supports an OpenAI-compatible API and lets you change the base URL. Enter Solid’s base URL, paste your API key and choose the model you want to use.',
      link: { href: '#setup', label: 'See how to connect' },
    },
    {
      question: 'How much will I save?',
      answer:
        'For each model, the calculator compares what you spend on OpenRouter with what the same usage would cost on Solid. It assumes four uncached input tokens per output token. Your savings depend on that mix, and some models cost more on Solid.',
      link: { href: '#savings', label: 'Calculate your savings' },
    },
    {
      question: 'What if a provider raises its price?',
      answer:
        'Solid looks for another reliable provider at or below your current rate. If none is available, requests to that model stop. You can review the new price and create a new key if you want to accept it.',
      link: { href: '#antseed', label: 'How Solid chooses a provider' },
    },
    {
      question: 'How do I pay for usage?',
      answer: `${topUp} Sign in with your email, then choose Top up in your dashboard to add credit. Each paid request comes out of your balance. You can track spending and remaining credit in your dashboard.`,
    },
    {
      question: 'Do I need credit to use free models?',
      answer: minimum
        ? `Yes. Keep at least ${minimum} in your balance to send requests, even to free models. Free requests don’t use up that credit.`
        : 'Yes. You need to keep a minimum balance to send requests. Free requests don’t use up that credit.',
    },
  ];
  return <Faq heading="Before you switch" items={items} />;
}

type Question = { question: string; answer: string; link?: { href: string; label: string } };

export function Faq({ heading, items }: { heading: string; items: Question[] }) {
  const [open, setOpen] = useState<string | null>(items[0]?.question ?? null);
  return (
    <section id="faq" className="wrap faq">
      <h2>{heading}</h2>
      <div>
        {items.map(({ question, answer, link }, index) => (
          <div className="question" key={question}>
            <h3>
              <button
                type="button"
                aria-expanded={open === question}
                aria-controls={`answer-${index}`}
                onClick={() => setOpen(open === question ? null : question)}
              >
                {question}
                <img alt="" src={open === question ? art.minus : art.plus} />
              </button>
            </h3>
            <div id={`answer-${index}`} hidden={open !== question}>
              <p>{answer}</p>
              {link && (
                <a href={link.href} className="green">
                  {link.label}
                  <img alt="" src={art.right} />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
