import { fetchAiApiPricing } from '@/lib/api/ai-api';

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
