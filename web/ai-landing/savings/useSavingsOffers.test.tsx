import React from 'react';

import { MAX_CATALOG_AGE_MS } from './prices';
import { useSavingsOffers } from './useSavingsOffers';

import type { AiApiModel, AiApiPublicPricing } from '@/lib/types/ai-api';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/components/AiApi/useAntseedPopularModels', () => ({
  useAntseedPopularModels: (models: AiApiModel[]) => models,
}));

it('clears the calculator and open catalog when an unchanged offer expires on an idle page', () => {
  const updatedAt = '2026-12-30T12:00:00Z';
  const data: AiApiPublicPricing = {
    available: true,
    updatedAt,
    baseUrl: null,
    cashbackTiers: [],
    cashbackSettlementDays: 0,
    models: [
      {
        id: 'glm-5',
        name: 'GLM 5',
        provider: null,
        logoUrl: null,
        inputUsdPerMTok: 1,
        outputUsdPerMTok: 2,
        openRouterInputUsdPerMTok: 2,
        openRouterOutputUsdPerMTok: 4,
        officialInputUsdPerMTok: null,
        officialOutputUsdPerMTok: null,
      },
    ],
  };
  const render = jest.fn();
  function Prices() {
    const { featured, ranked, updatedAt: stamp } = useSavingsOffers(data);
    render(featured.length, ranked.length, stamp);
    return null;
  }
  jest.useFakeTimers({ now: Date.parse(updatedAt) });
  let tree: { unmount: () => void } | undefined;
  try {
    act(() => {
      tree = create(<Prices />);
    });
    expect(render).toHaveBeenLastCalledWith(1, 1, updatedAt);
    act(() => {
      jest.advanceTimersByTime(MAX_CATALOG_AGE_MS + 1);
    });
    expect(render).toHaveBeenLastCalledWith(0, 0, undefined);
  } finally {
    act(() => {
      tree?.unmount();
    });
    jest.useRealTimers();
  }
});
