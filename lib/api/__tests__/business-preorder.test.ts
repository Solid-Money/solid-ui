/// <reference types="jest" />

jest.mock('@/lib/config', () => ({
  EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.example.com',
}));
jest.mock('@/lib/api', () => ({
  getJWTToken: () => null,
  getPlatformHeaders: () => ({ 'X-Platform': 'ios' }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const api = require('@/lib/api/business-preorder') as typeof import('@/lib/api/business-preorder');

const json = (status: number, body: unknown) =>
  ({ status, ok: status >= 200 && status < 300, json: async () => body }) as unknown as Response;

const offer = {
  enabled: true,
  priceUsd: 50,
  regularPriceUsd: 100,
  discountPercent: 50,
  launchLabel: 'Q1 2027',
  refundDeadline: '2027-06-30',
};
const preorder = {
  status: 'paid',
  paidUsd: '50.00',
  paidAt: '2026-12-22T10:00:00.000Z',
  company: {},
};

describe('business pre-order API client', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('returns a well-formed pre-order unchanged', async () => {
    const body = {
      offer: { ...offer, available: true },
      monthlyVolumeOptions: ['Under $10,000'],
      preorder,
    };
    fetchMock.mockResolvedValue(json(200, body));
    await expect(api.fetchMyBusinessPreorder()).resolves.toBe(body);

    fetchMock.mockResolvedValue(json(200, { ...body, preorder: null }));
    await expect(api.fetchMyBusinessPreorder()).resolves.toMatchObject({ preorder: null });
  });

  it('refuses a body the screens cannot render, instead of crashing them', async () => {
    for (const body of [
      {},
      { offer, monthlyVolumeOptions: [], preorder: null },
      { offer: { ...offer, available: true }, preorder: null },
      { offer: { ...offer, available: true }, monthlyVolumeOptions: [], preorder: 'paid' },
      {
        offer: { ...offer, available: true },
        monthlyVolumeOptions: [],
        preorder: { ...preorder, status: 'unknown' },
      },
    ]) {
      fetchMock.mockResolvedValue(json(200, body));
      await expect(api.fetchMyBusinessPreorder()).rejects.toThrow('Unexpected pre-order response');
    }
  });

  it('checks the public offer and a saved pre-order too', async () => {
    fetchMock.mockResolvedValue(json(200, offer));
    await expect(api.fetchBusinessPreorderOffer()).resolves.toBe(offer);
    fetchMock.mockResolvedValue(json(200, { ...offer, priceUsd: '50' }));
    await expect(api.fetchBusinessPreorderOffer()).rejects.toThrow('Unexpected offer response');

    fetchMock.mockResolvedValue(json(200, preorder));
    await expect(api.saveBusinessPreorderDetails({ name: 'Acme' })).resolves.toBe(preorder);
    fetchMock.mockResolvedValue(json(200, { status: 'paid' }));
    await expect(api.saveBusinessPreorderDetails({ name: 'Acme' })).rejects.toThrow(
      'Unexpected pre-order response',
    );
  });

  it('still throws the response on a refusal', async () => {
    const refusal = json(409, { message: 'Already refunded' });
    fetchMock.mockResolvedValue(refusal);
    await expect(api.saveBusinessPreorderDetails({ submit: true })).rejects.toBe(refusal);
  });
});
