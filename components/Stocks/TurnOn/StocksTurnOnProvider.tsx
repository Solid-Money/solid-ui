import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useStocksTurnOn } from '@/hooks/useStocksTurnOn';
import { track } from '@/lib/analytics';

import StocksTurnOnSheet from './StocksTurnOnSheet';

/**
 * Where the prompt came from, for the funnel: a tap on a stock entry point, or `stock_page` for
 * the stock's own page, which asks as it opens and again on Buy.
 */
export type StocksGateSource = 'stock_yield_row' | 'stock_row' | 'see_all' | 'stock_page';

export interface StocksGateIntent {
  source: StocksGateSource;
  /** The success screen's button, e.g. "Buy Apple" or "See all stocks". */
  continueLabel: string;
  /** What the tap would have done. Runs at once when Stocks are on. */
  action: () => void;
}

/** The prompt a screen shows as it opens. Nothing was tapped, so success just closes the sheet. */
export type StocksOpenPrompt = Omit<StocksGateIntent, 'action'>;

type RequireStocks = (intent: StocksGateIntent) => void;

const StocksGateContext = createContext<RequireStocks | null>(null);

const noop = () => {};

/**
 * Hosts the Turn on Stocks sheet for a screen, and hands its stock entry points
 * {@link useRequireStocks}.
 *
 * A tap goes straight through when Stocks are already on, or when this build has no v3 core to
 * move to. Otherwise the sheet opens, and what was tapped opens from its success screen. "Not now"
 * changes nothing, and the next stock tap asks again.
 *
 * With `promptOnOpen`, the sheet also opens once by itself while the screen is open, as soon as
 * the status says the Safe still has to turn Stocks on. It waits for the status: a Safe already on
 * v3, a build without the v3 core, a user outside the cohort, or a status read that failed never
 * sees it. "Not now" leaves the user on the screen. The screen passes `promptOnOpen` only while it
 * may present (focused, its transition over); until then the prompt waits.
 */
export const StocksTurnOnProvider = ({
  children,
  promptOnOpen,
}: {
  children: ReactNode;
  promptOnOpen?: StocksOpenPrompt;
}) => {
  const turnOn = useStocksTurnOn();
  const [intent, setIntent] = useState<StocksGateIntent | null>(null);
  const intentRef = useRef<StocksGateIntent | null>(null);
  intentRef.current = intent;

  const { status, isRefreshing, hasStatusError, reset } = turnOn;

  // Whether the sheet has opened on this mount, for the open prompt: once a tap has asked, it
  // never asks by itself, even after that sheet was dismissed.
  const hasPromptedRef = useRef(false);

  const requireStocks = useCallback<RequireStocks>(
    next => {
      if (status === 'on') {
        next.action();
        return;
      }
      hasPromptedRef.current = true;
      reset();
      setIntent(next);
      track(TRACKING_EVENTS.STOCKS_TURN_ON_PROMPTED, { source: next.source, status });
    },
    [status, reset],
  );

  const close = useCallback(() => {
    if (turnOn.phase !== 'done') {
      track(TRACKING_EVENTS.STOCKS_TURN_ON_DISMISSED, {
        source: intentRef.current?.source,
        phase: turnOn.phase,
      });
    }
    setIntent(null);
    reset();
  }, [turnOn.phase, reset]);

  const continueToIntent = useCallback(() => {
    const action = intentRef.current?.action;
    setIntent(null);
    reset();
    action?.();
  }, [reset]);

  // The sheet can open before the status has loaded, and Continue reads the chain again. Either
  // read can find Stocks already on (turned on from another device): then there is nothing to
  // ask, and what was tapped opens.
  useEffect(() => {
    if (intent && status === 'on' && turnOn.phase === 'idle') continueToIntent();
  }, [intent, status, turnOn.phase, continueToIntent]);

  // The open prompt, decided once per mount by the first status that answers with no read in
  // flight and none failed: a screen opened from a move's success button mounts on the
  // invalidated pre-move snapshot, and a refetch that fails keeps it, so neither may ask. Buy
  // still asks from such a status, and can be tried again.
  const openPromptRef = useRef(promptOnOpen);
  openPromptRef.current = promptOnOpen;
  const openPromptDecidedRef = useRef(false);
  const hasOpenPrompt = promptOnOpen !== undefined;
  useEffect(() => {
    const prompt = openPromptRef.current;
    if (!prompt || openPromptDecidedRef.current) return;
    if (status === undefined || isRefreshing || hasStatusError) return;
    openPromptDecidedRef.current = true;
    // On already, or a tap has asked on this mount (Buy while the status loaded).
    if (status === 'on' || hasPromptedRef.current) return;
    requireStocks({ ...prompt, action: noop });
  }, [hasOpenPrompt, status, isRefreshing, hasStatusError, requireStocks]);

  const value = useMemo(() => requireStocks, [requireStocks]);

  return (
    <StocksGateContext.Provider value={value}>
      {children}
      <StocksTurnOnSheet
        isOpen={intent !== null}
        onClose={close}
        status={turnOn.status}
        phase={turnOn.phase}
        blocker={turnOn.blocker}
        error={turnOn.error}
        continueLabel={intent?.continueLabel ?? 'Continue'}
        onCheck={turnOn.check}
        onTurnOn={turnOn.turnOn}
        onContinue={continueToIntent}
        onRetry={turnOn.turnOn}
      />
    </StocksGateContext.Provider>
  );
};

/**
 * Wraps a stock entry point in the Turn on Stocks check. Outside a provider it runs the action
 * as before, so a screen that never mounts one behaves as it always did.
 */
export const useRequireStocks = (): RequireStocks => {
  const requireStocks = useContext(StocksGateContext);
  return useMemo(() => requireStocks ?? (intent => intent.action()), [requireStocks]);
};
