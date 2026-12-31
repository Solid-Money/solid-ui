import {
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, CodeXml, Copy, LockKeyhole } from 'lucide-react-native';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { type AiApiAgentPrompt, fetchAiApiAgentSetup } from '@/lib/api/ai-api';
import { track } from '@/web/ai-landing/leave';

import { cardParts } from './agents';
import { agentLogos } from './art';

const COPIED_MS = 2000;

/** The card's agents, or nothing while the backend has it off or can't be reached. */
export function useAgentSetup() {
  const { data } = useQuery({
    queryKey: ['ai-api-public-agent'],
    queryFn: fetchAiApiAgentSetup,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return data?.enabled && data.agents.length ? data.agents : null;
}

function AgentLogo({ id }: { id: string }) {
  // Own entries only: an ID like `constructor` must not find Object's.
  const src = Object.prototype.hasOwnProperty.call(agentLogos, id) ? agentLogos[id] : undefined;
  // `custom`, and any agent this page doesn't know yet.
  if (!src) return <CodeXml size={25} color="currentColor" strokeWidth={1.75} />;
  return (
    <span className="agent-logo" data-agent={id}>
      <img alt="" src={src} />
    </span>
  );
}

function Picker({
  agents,
  chosen,
  onChoose,
}: {
  agents: AiApiAgentPrompt[];
  chosen: AiApiAgentPrompt;
  onChoose: (id: string) => void;
}) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = Math.max(0, agents.indexOf(chosen));

  useEffect(() => {
    if (!open) return;
    items.current[selected]?.focus();
    const outside = (event: PointerEvent) => {
      if (!host.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, selected]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const onKeyDown = (event: ReactKeyboardEvent) => {
    const current = items.current.findIndex(item => item === document.activeElement);
    const go = (index: number) => {
      event.preventDefault();
      items.current[(index + agents.length) % agents.length]?.focus();
    };
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') setOpen(false);
    else if (event.key === 'ArrowDown') go(current + 1);
    else if (event.key === 'ArrowUp') go(current - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(agents.length - 1);
  };

  return (
    <div className="agent-picker" ref={host}>
      <button
        type="button"
        ref={button}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Agent: ${chosen.label}`}
        onClick={() => setOpen(!open)}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <AgentLogo id={chosen.id} />
        <span>{chosen.label}</span>
        <ChevronDown size={17} color="currentColor" strokeWidth={1.75} />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Choose your agent" onKeyDown={onKeyDown}>
          {agents.map((agent, index) => (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={agent === chosen}
              key={agent.id}
              ref={item => {
                items.current[index] = item;
              }}
              tabIndex={agent === chosen ? 0 : -1}
              onClick={() => {
                onChoose(agent.id);
                close();
              }}
            >
              <AgentLogo id={agent.id} />
              <span>{agent.label}</span>
              {agent === chosen && <Check size={16} color="currentColor" strokeWidth={2} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Pick the agent, read what it will be told, and copy it. */
export function SetupPrompt({ agents }: { agents: AiApiAgentPrompt[] }) {
  const [chosenId, setChosenId] = useState(agents[0].id);
  const chosen = agents.find(agent => agent.id === chosenId) ?? agents[0];
  /** The agent shown now, for a copy that finishes after another is chosen. */
  const current = useRef(chosen.id);
  // The list can change under it: then the first agent is the one shown.
  useEffect(() => {
    current.current = chosen.id;
  }, [chosen.id]);
  // Kept with the agent it is about: another shown in its place starts without it.
  const [said, setFeedback] = useState<{ id: string; kind: 'copied' | 'failed' } | null>(null);
  const feedback = said?.id === chosen.id ? said.kind : null;
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!said) return;
    const timer = setTimeout(() => setFeedback(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [said]);

  async function copy() {
    const copying = chosen;
    try {
      await navigator.clipboard.writeText(copying.copy);
      track(TRACKING_EVENTS.AI_KEY_AGENT_PROMPT_COPIED, {
        agent: copying.id,
        kind: copying.kind,
        source: 'ai3',
      });
      // Said only of the agent still shown: the clipboard holds this one's.
      if (current.current === copying.id) setFeedback({ id: copying.id, kind: 'copied' });
    } catch {
      if (current.current !== copying.id) return;
      // Selected instead, for the keyboard to copy.
      const target =
        copying.kind === 'connector' ? body.current?.querySelector('.prompt-url') : body.current;
      if (target) document.getSelection?.()?.selectAllChildren(target);
      setFeedback({ id: copying.id, kind: 'failed' });
    }
  }

  const copyLabel = chosen.kind === 'connector' ? 'Copy URL' : 'Copy prompt';
  return (
    <div className="prompt-card">
      <div className="prompt-head">
        <Picker
          agents={agents}
          chosen={chosen}
          onChoose={id => {
            current.current = id;
            setChosenId(id);
            setFeedback(null);
          }}
        />
        <button
          type="button"
          className="prompt-copy"
          data-copied={feedback === 'copied'}
          onClick={copy}
        >
          {feedback === 'copied' ? (
            <Check size={18} color="currentColor" strokeWidth={2} />
          ) : (
            <Copy size={18} color="currentColor" strokeWidth={1.75} />
          )}
          <span aria-live="polite">
            {feedback === 'copied'
              ? 'Copied'
              : feedback === 'failed'
                ? 'Select to copy'
                : copyLabel}
          </span>
        </button>
      </div>
      <div className="prompt-body" ref={body}>
        {cardParts(chosen).map(({ text, url }, index) =>
          url ? (
            <span className="prompt-url" key={index}>
              {text}
            </span>
          ) : (
            <span key={index}>{text}</span>
          ),
        )}
      </div>
      <div className="prompt-foot">
        <LockKeyhole size={17} color="currentColor" strokeWidth={1.75} />
        <span>
          Your key is created after you approve in your browser. It never goes through the chat.
        </span>
      </div>
    </div>
  );
}

/** Setting up a coding agent, or a chat app's connector, from one line to paste. */
export function AgentSetup({ agents, action }: { agents: AiApiAgentPrompt[]; action: ReactNode }) {
  return (
    <section id="agent-setup" className="wrap agents" aria-labelledby="agents-title">
      <div className="agents-pitch">
        <h2 id="agents-title">
          Keep your agent.
          <br />
          Cut your costs.
        </h2>
        <p>Choose your agent, then copy the prompt into its chat.</p>
        {action}
      </div>
      <SetupPrompt agents={agents} />
    </section>
  );
}
