import { hasUnsavedQrPayData, useQrPayStore } from '@/store/useQrPayStore';

import type { QrPayDecodeResult, QrPayQuote } from '@/lib/types';

const decode = (overrides: Partial<QrPayDecodeResult> = {}): QrPayDecodeResult => ({
  decodeId: 'dec_1',
  currency: 'IDR',
  rail: 'QRIS',
  merchantName: 'Warung Bu Sri',
  ...overrides,
});

const quote = (quoteId: string): QrPayQuote => ({
  quoteId,
  currency: 'IDR',
  localAmount: '50000',
  usdcAmount: '3.12',
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
});

describe('useQrPayStore', () => {
  beforeEach(() => useQrPayStore.getState().reset());

  it('starts a dynamic code on its fixed amount', () => {
    useQrPayStore.getState().setDecode(decode({ fixedAmount: '75000' }));
    expect(useQrPayStore.getState().localAmount).toBe('75000');
  });

  it('keeps the payment key across retries at the same price', () => {
    const store = useQrPayStore.getState();
    store.setQuote(quote('q1'));
    store.setAttempt({ idempotencyKey: 'key-1', chainId: 8453, tokenSymbol: 'USDT' });
    store.setQuote(quote('q1'));
    expect(useQrPayStore.getState().idempotencyKey).toBe('key-1');
  });

  it('drops the key and payment when the price changes', () => {
    const store = useQrPayStore.getState();
    store.setQuote(quote('q1'));
    store.setAttempt({ idempotencyKey: 'key-1', chainId: 8453, tokenSymbol: 'USDT' });
    store.setQuote(quote('q2'));
    const state = useQrPayStore.getState();
    expect(state.idempotencyKey).toBeUndefined();
    expect(state.chainId).toBeUndefined();
    expect(state.tokenSymbol).toBeUndefined();
    expect(state.payment).toBeNull();
  });

  it('drops the price when the amount changes', () => {
    const store = useQrPayStore.getState();
    store.setDecode(decode());
    store.setLocalAmount('50000');
    store.setQuote(quote('q1'));
    store.setLocalAmount('60000');
    expect(useQrPayStore.getState().quote).toBeNull();
  });

  it('keeps Pay off after an unconfirmed send until the code is scanned again', () => {
    const store = useQrPayStore.getState();
    store.setDecode(decode());
    store.setUnconfirmedSend();
    store.setQuote(quote('q2'));
    store.setLocalAmount('60000');
    expect(useQrPayStore.getState().unconfirmedSend).toBe(true);

    store.setDecode(decode({ decodeId: 'dec_2' }));
    expect(useQrPayStore.getState().unconfirmedSend).toBe(false);

    store.setUnconfirmedSend();
    store.restart();
    expect(useQrPayStore.getState().unconfirmedSend).toBe(false);
  });

  it('scans again from where the flow started, still returning there after KYC', () => {
    const store = useQrPayStore.getState();
    store.setEntry('recipient_scan');
    store.setKycActive(true);
    store.setDecode(decode());
    store.restart();
    const state = useQrPayStore.getState();
    expect(state.entry).toBe('recipient_scan');
    expect(state.kycActive).toBe(true);
    expect(state.decode).toBeNull();
  });

  it('asks before discarding a typed amount, but not once the USDC is out', () => {
    const store = useQrPayStore.getState();
    store.setDecode(decode());
    expect(hasUnsavedQrPayData()).toBe(false);
    store.setLocalAmount('50000');
    expect(hasUnsavedQrPayData()).toBe(true);
    store.setFundingTxHash('0xabc');
    expect(hasUnsavedQrPayData()).toBe(false);
  });
});
