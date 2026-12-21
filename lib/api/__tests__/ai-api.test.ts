import { fetchAiApiPricing } from '@/lib/api/ai-api';

jest.mock('@/lib/api', () => ({
  getJWTToken: jest.fn(),
  getPlatformHeaders: jest.fn(),
}));
jest.mock('@/lib/config', () => ({
  EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.example.test',
}));

it('preserves supported public catalog capabilities without rejecting new or absent tags', async () => {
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
      ],
    }),
  } as Response);

  try {
    const pricing = await fetchAiApiPricing();
    expect(pricing.models[0].capabilities).toEqual(['chat', 'vision']);
    expect(pricing.models[1].capabilities).toBeUndefined();
  } finally {
    fetchMock.mockRestore();
  }
});
