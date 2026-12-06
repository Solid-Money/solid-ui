import {
  cashbackAssetButton,
  envelopeColors,
  fillCashbackAssetCopy,
  formatResetDate,
  initialCashbackAssetIndex,
  mixHex,
  readCashbackAssetError,
  withAlpha,
} from '@/lib/cashbackAsset';

import type { AvailableCashbackAssetState } from '@/lib/types/cashback-asset';

const state = (
  overrides: Partial<AvailableCashbackAssetState> = {},
): AvailableCashbackAssetState => ({
  available: true,
  reason: 'team',
  current: {
    asset: 'BTC',
    label: 'BTC',
    isDefault: false,
    chosenAt: '2027-03-02T00:00:00.000Z',
    unavailablePick: null,
  },
  assets: [
    { key: 'FUSE', label: 'FUSE', description: '', payoutToken: 'soFUSE', color: '#94F27F' },
    { key: 'BTC', label: 'BTC', description: '', payoutToken: 'soBTC', color: '#F7931A' },
    { key: 'NVDA', label: 'NVIDIA', description: '', payoutToken: 'soNVDA', color: '#76B900' },
  ],
  copy: {
    entryTitle: 'Cashback asset',
    entrySubtitle: 'Get your cashback in {asset}',
    pickerTitle: 'Cashback asset: {asset}',
    pickerSubtitle: 'Once a month',
    confirmLabel: 'Confirm',
    selectedLabel: 'Selected',
    limitReachedLabel: 'You can change again on {date}',
    successTitle: '{asset} cashback — All set',
    successSubtitle: 'Future purchases earn {asset} cashback',
    successButton: 'Back',
  },
  change: { allowed: true, remaining: 1, limit: 1, resetsAt: '2027-04-01T00:00:00.000Z' },
  ...overrides,
});

describe('cashback asset picker rules', () => {
  it('opens on the current asset', () => {
    expect(initialCashbackAssetIndex(state())).toBe(1);
    expect(
      initialCashbackAssetIndex(state({ current: { ...state().current, asset: 'EUR' } })),
    ).toBe(0);
  });

  it('dims the button on the current asset, offers Confirm elsewhere', () => {
    expect(cashbackAssetButton(state(), 'BTC')).toEqual({
      kind: 'selected',
      label: 'Selected',
      disabled: true,
    });
    expect(cashbackAssetButton(state(), 'NVDA')).toEqual({
      kind: 'confirm',
      label: 'Confirm',
      disabled: false,
    });
  });

  it('says when changes reset once the month is used', () => {
    const used = state({
      change: { allowed: false, remaining: 0, limit: 1, resetsAt: '2027-04-01T00:00:00.000Z' },
    });
    expect(cashbackAssetButton(used, 'FUSE')).toEqual({
      kind: 'limit',
      label: 'You can change again on Apr 1',
      disabled: true,
    });
  });

  it('fills copy and formats the reset date in UTC', () => {
    expect(fillCashbackAssetCopy('{asset} cashback — {asset}', { asset: 'FUSE' })).toBe(
      'FUSE cashback — FUSE',
    );
    expect(formatResetDate('2027-12-01T00:00:00.000Z')).toBe('Dec 1');
    expect(formatResetDate('nope')).toBe('');
    expect(formatResetDate(null)).toBe('');
  });

  it('mixes colours and falls back on a bad one', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(withAlpha('#94F27F', 1)).toBe('#94f27fff');
    expect(envelopeColors('not-a-colour').pocketBottom).toBe('#FFFFFF');
    expect(envelopeColors('not-a-colour').pocketTop).toBe(mixHex('#94F27F', '#FFFFFF', 0.25));
  });

  it('reads a refused change', async () => {
    const limit = await readCashbackAssetError(
      new Response(
        JSON.stringify({
          message: 'You have used this month’s cashback asset change',
          code: 'CASHBACK_ASSET_CHANGE_LIMIT_REACHED',
          resetsAt: '2027-04-01T00:00:00.000Z',
        }),
        { status: 429 },
      ),
    );
    expect(limit).toMatchObject({
      status: 429,
      limitReached: true,
      resetsAt: '2027-04-01T00:00:00.000Z',
    });

    const other = await readCashbackAssetError(new Error('offline'));
    expect(other.limitReached).toBe(false);
    expect(other.message).toMatch(/could not be changed/);
  });
});
