import { type ReactNode, useEffect, useState } from 'react';

import { art } from '@/web/ai-landing/savings/art';
import { dollars } from '@/web/ai-landing/savings/prices';

import check from './art/check.svg?url';
import claude from './art/claude-code.svg?url';
import codex from './art/codex.svg?url';
import copyDark from './art/copy-dark.svg?url';
import lock from './art/lock.svg?url';
import openclaw from './art/openclaw.svg?url';
import opencode from './art/opencode.svg?url';
import copyIcon from './art/prompt-copy.svg?url';
import { Dialog } from './Controls';
import { setupLine, skillPath } from './skill';

const icons = { claude, codex, openclaw, opencode };

function AgentIcon({ agent }: { agent: keyof typeof icons }) {
  return (
    <span className={'agent-icon ' + agent}>
      <img src={icons[agent]} alt="" />
    </span>
  );
}

export function Setup({
  action,
  open,
  setOpen,
}: {
  action: ReactNode;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const [status, setStatus] = useState<'ready' | 'copied' | 'error'>('ready');
  const origin = typeof window === 'undefined' ? 'https://app.solid.xyz' : window.location.origin;
  const prompt = setupLine(origin);
  const copied = status === 'copied';
  useEffect(() => {
    if (!copied) return;
    const reset = setTimeout(() => setStatus('ready'), 6000);
    return () => clearTimeout(reset);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setStatus('copied');
    } catch {
      setStatus('error');
      setOpen(true);
    }
  }
  return (
    <>
      <div className="actions" id="setup">
        {action}
        <button
          type="button"
          className="copy-prompt"
          onClick={copy}
          data-copied={copied}
          aria-live="polite"
        >
          <img src={copied ? check : copyIcon} alt="" />
          {copied ? 'Prompt copied' : 'Copy agent prompt'}
        </button>
      </div>
      <div className="agent-tools">
        {copied ? (
          <>
            <span role="status">
              Paste into your agent’s chat.<span className="desktop"> Keep your key private.</span>
            </span>
            <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
              View prompt <img src={art.right} alt="" />
            </button>
          </>
        ) : (
          <>
            <span>
              <AgentIcon agent="claude" /> Claude Code
            </span>
            <span>
              <AgentIcon agent="codex" /> Codex
            </span>
            <span>
              <AgentIcon agent="openclaw" /> OpenClaw
            </span>
            <span className="desktop">
              <AgentIcon agent="opencode" /> OpenCode
            </span>
          </>
        )}
      </div>
      {open && (
        <Dialog
          labelledBy="skill-title"
          className="skill-dialog"
          onClose={() => {
            setOpen(false);
            if (status === 'error') setStatus('ready');
          }}
        >
          <h2 id="skill-title">Connect your agent</h2>
          <p>
            Paste this prompt into Claude Code, Codex, OpenClaw or OpenCode. Your agent will ask
            before changing any settings.
          </p>
          <div className="skill-prompt">
            Set up Solid for me: <span className="green">{origin + skillPath}</span>
          </div>
          {status === 'error' && <p role="alert">Select the prompt above and copy it manually.</p>}
          <p className="key-hint">
            <img src={lock} alt="" />
            Set your API key locally. Keep it out of chat.
          </p>
          <button
            className="cta"
            data-copied={copied}
            type="button"
            onClick={copy}
            aria-live="polite"
          >
            <img src={copied ? check : copyDark} alt="" />
            {copied ? 'Prompt copied' : 'Copy agent prompt'}
          </button>
        </Dialog>
      )}
    </>
  );
}

const examples = [
  { agent: 'opencode', name: 'Code review', used: 18.2, limit: 25 },
  { agent: 'codex', name: 'Bug fixes', used: 7.65, limit: 20 },
  { agent: 'openclaw', name: 'Research', used: 4.1, limit: 15 },
] as const;

export function Budgets({ action }: { action: ReactNode }) {
  return (
    <section className="band">
      <div className="wrap budgets">
        <div>
          <h2>
            Give each agent
            <br />
            <span className="green">its own budget.</span>
          </h2>
          <p>
            Create a key for each agent, set a monthly limit and track what it spends. All your keys
            draw from one prepaid balance.
          </p>
          {action}
        </div>
        <div className="budget-card">
          <div>
            <h3>Agent keys</h3>
            <span>Example · This month</span>
          </div>
          {examples.map(({ agent, name, used, limit }) => (
            <div className="budget-row" key={name}>
              <AgentIcon agent={agent} />
              {name}
              <strong>{dollars(used)}</strong>
              <span>/ &nbsp;{dollars(limit, 0)}</span>
              <span className="rail" aria-hidden="true">
                <span style={{ width: (100 * used) / limit + '%' }} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
