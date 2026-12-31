import { fetchAiApiAgentSetup, fetchAiApiPricing, loadPublicPricing } from '@/lib/api/ai-api';

jest.mock('@/lib/api', () => ({
  getJWTToken: jest.fn(),
  getPlatformHeaders: jest.fn(),
}));
jest.mock('@/lib/config', () => ({
  EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.example.test',
}));

it('preserves supported capabilities and video unit prices in the public catalog', async () => {
  const model = {
    id: 'example',
    name: 'Example',
    provider: null,
    logoUrl: null,
    inputUsdPerMTok: 0.1,
    outputUsdPerMTok: 0.4,
    officialInputUsdPerMTok: null,
    officialOutputUsdPerMTok: null,
  };
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({
      available: true,
      baseUrl: null,
      cashbackTiers: [],
      cashbackSettlementDays: 14,
      models: [
        { ...model, capabilities: ['chat', 'new-tag', 'vision'] },
        { ...model, id: 'legacy' },
        { ...model, id: 'long', openRouterMinPromptTokens: 272000 },
        {
          ...model,
          id: 'image',
          serviceKind: 'image',
          veniceUnitPrice: { unit: 'output_images', priceUsd: 0.01, match: { size: '1K' } },
        },
        { ...model, id: 'venice', veniceInputUsdPerMTok: 0.165, veniceOutputUsdPerMTok: 0.66 },
        {
          ...model,
          id: 'example/text-to-video',
          serviceKind: 'video',
          capabilities: ['image-video'],
          unitPrices: [{ unit: 'video_seconds', priceUsd: 0.068 }],
        },
      ],
    }),
  } as Response);

  try {
    const pricing = await fetchAiApiPricing();
    expect(pricing.models[0].capabilities).toEqual(['chat', 'vision']);
    expect(pricing.models[1].capabilities).toBeUndefined();
    expect(pricing.models[2].openRouterMinPromptTokens).toEqual(272000);
    expect(pricing.models[3].veniceUnitPrice).toEqual({
      unit: 'output_images',
      priceUsd: 0.01,
      match: { size: '1K' },
    });
    expect(pricing.models[4]).toMatchObject({
      veniceInputUsdPerMTok: 0.165,
      veniceOutputUsdPerMTok: 0.66,
    });
    expect(pricing.models[5]).toMatchObject({
      serviceKind: 'video',
      unitPrices: [{ unit: 'video_seconds', priceUsd: 0.068 }],
      capabilities: ['image-video'],
    });
  } finally {
    fetchMock.mockRestore();
  }
});

it('reads the agent setup card, leaving out a row it cannot show', async () => {
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({
      enabled: true,
      setupUrl: 'https://api.example.test/accounts/v1/ai/skill.md',
      agents: [
        {
          id: 'claude-code',
          label: 'Claude Code',
          kind: 'prompt',
          text: 'Read https://api.example.test/accounts/v1/ai/skill.md?agent=claude-code and set me up.',
          copy: 'Read https://api.example.test/accounts/v1/ai/skill.md?agent=claude-code and set me up.',
        },
        { id: 'next', label: 'Next', kind: 'plugin', text: '', copy: 'x' },
        {
          id: 'chatgpt',
          label: 'ChatGPT',
          kind: 'connector',
          text: 'Add it as a connector:',
          copy: 'https://api.example.test/mcp',
        },
      ],
    }),
  } as Response);

  try {
    const setup = await fetchAiApiAgentSetup();
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.example.test/accounts/v1/ai-api/public/agent',
      { credentials: 'omit' },
    );
    expect(setup.enabled).toBe(true);
    expect(setup.agents.map(agent => agent.id)).toEqual(['claude-code', 'chatgpt']);
  } finally {
    fetchMock.mockRestore();
  }
});

it('throws the answer when the agent setup card cannot be read', async () => {
  const answer = { ok: false, status: 503 } as Response;
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(answer);
  try {
    await expect(fetchAiApiAgentSetup()).rejects.toBe(answer);
  } finally {
    fetchMock.mockRestore();
  }
});

it('uses the same anonymous public GET for page rendering and browser refreshes', async () => {
  const catalog = {
    available: false,
    updatedAt: '2026-12-31T12:00:00Z',
    baseUrl: null,
    cashbackTiers: [],
    cashbackSettlementDays: 14,
    models: [],
  };
  const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => catalog,
  } as Response);
  try {
    const signal = new AbortController().signal;
    const url = 'https://api.example.test/accounts/v1/ai-api/public/pricing?video=1&media=1';
    await expect(loadPublicPricing(signal)).resolves.toEqual(catalog);
    await expect(fetchAiApiPricing()).resolves.toEqual(catalog);
    expect(fetchMock.mock.calls).toEqual([
      [url, { credentials: 'omit', signal }],
      [url, { credentials: 'omit' }],
    ]);
  } finally {
    fetchMock.mockRestore();
  }
});
