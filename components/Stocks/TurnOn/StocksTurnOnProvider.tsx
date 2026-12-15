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

/** Where the first stock tap came from, for the funnel. */
export type StocksGateSource = 'stock_yield_row' | 'stock_row' | 'see_all';

export interface StocksGateIntent {
  source: StocksGateSource;
  /** The success screen's button, e.g. "Buy Apple" or "See all stocks". */
  continueLabel: string;
  /** What the tap would have done. Runs at once when Stocks are on. */
  action: () => void;
}

type RequireStocks = (intent: StocksGateIntent) => void;

const StocksGateContext = createContext<RequireStocks | null>(null);

/**
 * Hosts the Turn on Stocks sheet for a screen, and hands its stock entry points
 * {@link useRequireStocks}.
 *
 * A tap goes straight through when Stocks are already on, or when this build has no v3 core to
 * move to. Otherwise the sheet opens, and what was tapped opens from its success screen. "Not now"
 * changes nothing, and the next stock tap asks again.
 */
export const StocksTurnOnProvider = ({ children }: { children: ReactNode }) => {
  const turnOn = useStocksTurnOn();
  const [intent, setIntent] = useState<StocksGateIntent | null>(null);
  const intentRef = useRef<StocksGateIntent | null>(null);
  intentRef.current = intent;

  const { status, reset } = turnOn;

  const requireStocks = useCallback<RequireStocks>(
    next => {
      if (status === 'on') {
        next.action();
        return;
      }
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
