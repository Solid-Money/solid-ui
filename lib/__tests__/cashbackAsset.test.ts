import {
  cashbackAssetButton,
  cashbackAssetCardText,
  cashbackClaimPlan,
  cashbackPickPrompt,
  cashbackRewardsTotalUsd,
  cashbackTxUrl,
  fillCashbackAssetCopy,
  formatCutoffDate,
  formatExampleUsd,
  formatPercent,
  formatResetDate,
  formatRewardUsd,
  formatTokenAmount,
  fusePayoutToken,
  groupCashbackHistory,
  initialCashbackAssetIndex,
  isCashbackAssetClaimResult,
  isCashbackAssetHistoryPage,
  isCashbackAssetRewardsView,
  isCashbackAssetState,
  isCashbackRewardsEmpty,
  mixHex,
  onboardingNeedsSave,
  readCashbackAssetError,
  readCashbackClaimError,
  withAlpha,
} from '@/lib/cashbackAsset';
import {
  CASHBACK_ASSET_PREVIEW_COPY as copy,
  LOCAL_CASHBACK_PICKER,
  LOCAL_CASHBACK_REWARDS,
} from '@/lib/localRewardsPreview';

import type {
  AvailableCashbackAssetRewards,
  AvailableCashbackAssetState,
  CashbackAssetHistoryItem,
  CashbackAssetOption,
} from '@/lib/types/cashback-asset';

const option = (overrides: Partial<CashbackAssetOption> & Pick<CashbackAssetOption, 'key'>) => ({
  label: overrides.key,
  description: '',
  payoutToken: `so${overrides.key}`,
  color: '#94F27F',
  apyPercent: null,
  feeFree: false,
  available: true,
  unavailableReason: null,
  ...overrides,
});

const state = (
  overrides: Partial<AvailableCashbackAssetState> = {},
): AvailableCashbackAssetState => ({
  available: true,
  reason: 'team',
  current: {
    asset: 'BTC',
    label: 'Bitcoin',
    isDefault: false,
    chosenAt: '2027-03-02T00:00:00.000Z',
    unavailablePick: null,
  },
  assets: [
    option({ key: 'FUSE', feeFree: true }),
    option({ key: 'BTC', label: 'Bitcoin' }),
    option({ key: 'NVDA', label: 'NVIDIA', available: false, unavailableReason: 'country' }),
    option({ key: 'USD', label: 'USD' }),
  ],
  copy,
  change: { allowed: true, remaining: 1, limit: 1, resetsAt: '2027-04-01T00:00:00.000Z' },
  rules: { fuseShare: 0.1, exampleUsd: 10 },
  ...overrides,
});

const rewards = (
  overrides: Partial<AvailableCashbackAssetRewards> = {},
): AvailableCashbackAssetRewards => ({
  available: true,
  claimEnabled: true,
  minClaimUsd: 1,
  maxClaimUsd: 0,
  readyUsd: 47.32,
  pendingUsd: 9,
  processingUsd: 0,
  current: { asset: 'USD', label: 'USD', feeFree: false, userPercent: 90 },
  claimable: [
    {
      asset: 'USD',
      label: 'USD',
      payoutToken: 'soUSD',
      tokenAmount: '37.32',
      usd: 37.32,
      apyPercent: 7.5,
      count: 4,
      claimable: true,
    },
    {
      asset: 'EUR',
      label: 'EUR',
      payoutToken: 'soEUR',
      tokenAmount: '8.6',
      usd: 10,
      apyPercent: null,
      count: 1,
      claimable: true,
    },
    {
      asset: 'BTC',
      label: 'Bitcoin',
      payoutToken: 'soBTC',
      tokenAmount: '0.0000912',
      usd: 6,
      apyPercent: null,
      count: 1,
      claimable: false,
    },
  ],
  pending: [
    {
      asset: 'AAPL',
      label: 'Apple',
      payoutToken: 'soAAPL',
      usd: 9,
      reason: 'market_closed',
      count: 1,
    },
  ],
  processing: [],
  hasHistory: true,
  copy,
  ...overrides,
});

it('shows valid local preview balances with claims disabled', () => {
  expect(isCashbackAssetRewardsView(LOCAL_CASHBACK_REWARDS)).toBe(true);
  expect(cashbackRewardsTotalUsd(LOCAL_CASHBACK_REWARDS)).toBe(56.32);
  expect(cashbackClaimPlan(LOCAL_CASHBACK_REWARDS).blocked).toBe('disabled');
  expect(cashbackClaimPlan(LOCAL_CASHBACK_REWARDS, 'USD').blocked).toBe('disabled');
});

it('opens the local picker on the preview payout asset with changes disabled', () => {
  expect(isCashbackAssetState(LOCAL_CASHBACK_PICKER)).toBe(true);
  const { assets } = LOCAL_CASHBACK_PICKER;
  const currentIndex = initialCashbackAssetIndex(LOCAL_CASHBACK_PICKER);
  expect(assets[currentIndex].key).toBe(LOCAL_CASHBACK_REWARDS.current.asset);
  expect(assets.every(asset => cashbackAssetButton(LOCAL_CASHBACK_PICKER, asset).disabled)).toBe(
    true,
  );
});

describe('cashback asset picker', () => {
  it('opens on the current asset, else the first one the user may pick', () => {
    expect(initialCashbackAssetIndex(state())).toBe(1);
    expect(
      initialCashbackAssetIndex(state({ current: { ...state().current, asset: 'EUR' } })),
    ).toBe(0);
    const blockedFirst = state({
      current: { ...state().current, asset: 'EUR' },
      assets: [option({ key: 'NVDA', available: false }), option({ key: 'USD' })],
    });
    expect(initialCashbackAssetIndex(blockedFirst)).toBe(1);
  });

  it('works out the example: 100% with no fee for FUSE, 90% elsewhere', () => {
    const fuse = cashbackAssetCardText(state(), state().assets[0]);
    expect(fuse).toMatchObject({
      badge: '100% · no fee',
      lead: 'On every $10 of cashback',
      headline: 'You get $10 in soFUSE',
      note: null,
    });
    const btc = cashbackAssetCardText(state(), state().assets[1]);
    expect(btc).toMatchObject({
      badge: '90%',
      headline: 'You get $9 in soBTC',
      note: null,
    });
  });

  it('says why a blocked asset cannot be picked, and what can', () => {
    expect(cashbackAssetCardText(state(), state().assets[2])).toEqual({
      badge: 'Not available',
      cardLine: 'soNVDA · Not available in your country',
      lead: 'Not available in your country',
      headline: 'Pick another asset',
      note: 'FUSE, Bitcoin and USD are available to you.',
    });
  });

  it('uses the configured payout token and keeps the APY on the card', () => {
    const eur = option({ key: 'EUR', payoutToken: 'soEURC', description: 'Earns 3.2% APY' });
    expect(cashbackAssetCardText(state(), eur)).toMatchObject({
      cardLine: 'soEURC · Earns 3.2% APY',
      headline: 'You get $9 in soEURC',
    });
    expect(cashbackAssetButton(state(), eur).label).toBe('Get cashback in soEURC');
    expect(
      cashbackAssetCardText(state(), option({ key: 'BTC', description: 'BTC' })).cardLine,
    ).toBe('soBTC');
    expect(
      cashbackAssetCardText(state(), option({ key: 'USD', description: 'soUSD' })).cardLine,
    ).toBe('soUSD');
    expect(cashbackAssetCardText(state(), option({ key: 'USD' })).cardLine).toBe('soUSD');
  });

  it('labels the settings button for each case', () => {
    const [fuse, btc, nvda] = state().assets;
    expect(cashbackAssetButton(state(), btc)).toEqual({
      kind: 'selected',
      label: 'You get cashback in soBTC',
      disabled: true,
    });
    expect(cashbackAssetButton(state(), fuse)).toEqual({
      kind: 'confirm',
      label: 'Get cashback in soFUSE',
      disabled: false,
    });
    const fuseSelected = state({ current: { ...state().current, asset: 'FUSE', label: 'FUSE' } });
    expect(cashbackAssetButton(fuseSelected, btc)).toEqual({
      kind: 'confirm',
      label: 'Get cashback in soBTC',
      disabled: false,
    });
    expect(cashbackAssetButton(state(), nvda)).toEqual({
      kind: 'unavailable',
      label: 'Get cashback in soNVDA',
      disabled: true,
    });
    const used = state({
      change: { allowed: false, remaining: 0, limit: 1, resetsAt: '2027-04-01T00:00:00.000Z' },
    });
    expect(cashbackAssetButton(used, fuse)).toEqual({
      kind: 'limit',
      label: 'You can change again on Apr 1',
      disabled: true,
    });
  });

  it('lets a user who never picked confirm the default they are shown (T-665)', () => {
    const [fuse, btc] = state().assets;
    const unpicked = state({
      current: {
        ...state().current,
        asset: 'FUSE',
        label: 'FUSE',
        isDefault: true,
        chosenAt: null,
      },
    });
    expect(cashbackAssetButton(unpicked, fuse)).toEqual({
      kind: 'confirm',
      label: 'Get cashback in soFUSE',
      disabled: false,
    });
    expect(cashbackAssetButton(unpicked, btc)).toEqual({
      kind: 'confirm',
      label: 'Get cashback in soBTC',
      disabled: false,
    });
    // A first pick is free: the month's changes don't hold it.
    const usedUp = state({
      current: unpicked.current,
      change: { allowed: false, remaining: 0, limit: 1, resetsAt: '2027-04-01T00:00:00.000Z' },
    });
    expect(cashbackAssetButton(usedUp, fuse).kind).toBe('confirm');
    // Once they picked, their asset reads as selected again.
    const picked = state({
      current: { ...unpicked.current, isDefault: false, chosenAt: '2027-03-02T00:00:00.000Z' },
    });
    expect(cashbackAssetButton(picked, fuse)).toEqual({
      kind: 'selected',
      label: 'You get cashback in soFUSE',
      disabled: true,
    });
  });

  it('continues in onboarding on any asset the user may pick', () => {
    const [, btc, nvda] = state().assets;
    expect(cashbackAssetButton(state(), btc, 'onboarding')).toEqual({
      kind: 'continue',
      label: 'Continue',
      disabled: false,
    });
    expect(cashbackAssetButton(state(), nvda, 'onboarding')).toEqual({
      kind: 'unavailable',
      label: 'Continue',
      disabled: true,
    });
  });

  it("holds a later pick of another asset in onboarding once the month's changes are used", () => {
    const [fuse, btc] = state().assets;
    const change = {
      allowed: false,
      remaining: 0,
      limit: 1,
      resetsAt: '2027-04-01T00:00:00.000Z',
    };
    const used = state({ change });
    expect(cashbackAssetButton(used, fuse, 'onboarding')).toEqual({
      kind: 'limit',
      label: 'You can change again on Apr 1',
      disabled: true,
    });
    // Their current asset needs no save, and a first pick is free.
    expect(cashbackAssetButton(used, btc, 'onboarding').kind).toBe('continue');
    const never = state({ change, current: { ...state().current, chosenAt: null } });
    expect(cashbackAssetButton(never, fuse, 'onboarding').kind).toBe('continue');
  });

  it('saves a first pick even of the current asset, later only a different one', () => {
    const never = state({ current: { ...state().current, chosenAt: null } });
    expect(onboardingNeedsSave(never, 'BTC')).toBe(true);
    expect(onboardingNeedsSave(state(), 'BTC')).toBe(false);
    expect(onboardingNeedsSave(state(), 'FUSE')).toBe(true);
  });
});

describe('cashback rewards', () => {
  it('claims everything claimable, leaving out what no transfer pays yet', () => {
    const plan = cashbackClaimPlan(rewards());
    expect(plan.groups.map(group => group.asset)).toEqual(['USD', 'EUR']);
    expect(plan.usd).toBe(47.32);
    expect(plan.blocked).toBeNull();
  });

  it('claims one asset', () => {
    expect(cashbackClaimPlan(rewards(), 'EUR')).toMatchObject({ usd: 10, blocked: null });
    expect(cashbackClaimPlan(rewards(), 'BTC')).toMatchObject({ usd: 0, blocked: 'nothing' });
  });

  it('blocks below the minimum, above the maximum and while claims are off', () => {
    expect(cashbackClaimPlan(rewards({ minClaimUsd: 50 })).blocked).toBe('below_minimum');
    expect(cashbackClaimPlan(rewards({ maxClaimUsd: 20 })).blocked).toBe('above_maximum');
    expect(cashbackClaimPlan(rewards({ maxClaimUsd: 0 })).blocked).toBeNull();
    expect(cashbackClaimPlan(rewards({ claimEnabled: false })).blocked).toBe('disabled');
  });

  it('shows the empty state only with nothing earned, in flight or in history', () => {
    expect(isCashbackRewardsEmpty(rewards())).toBe(false);
    expect(
      isCashbackRewardsEmpty(
        rewards({ claimable: [], pending: [], processing: [], hasHistory: false }),
      ),
    ).toBe(true);
    expect(
      isCashbackRewardsEmpty(
        rewards({ claimable: [], pending: [], processing: [], hasHistory: true }),
      ),
    ).toBe(false);
  });

  it('totals ready and pending rewards, excluding transfers already claimed', () => {
    const view = rewards({ processingUsd: 5 });
    expect(cashbackRewardsTotalUsd(view)).toBe(56.32);
    expect(cashbackClaimPlan(view).usd).toBe(47.32);
  });

  it('counts held rewards in the total and out of the empty state, never in a claim', () => {
    const view = rewards({ heldUsd: 3.5 });
    expect(cashbackRewardsTotalUsd(view)).toBe(59.82);
    expect(cashbackClaimPlan(view).usd).toBe(47.32);
    const onlyHeld = { claimable: [], pending: [], processing: [], hasHistory: false };
    expect(isCashbackRewardsEmpty(rewards({ ...onlyHeld, heldUsd: 3.5 }))).toBe(false);
    expect(isCashbackRewardsEmpty(rewards({ ...onlyHeld, heldUsd: 0 }))).toBe(true);
  });

  it('asks to pick an asset for held rewards, or before the old payouts end', () => {
    expect(cashbackPickPrompt(rewards({ heldUsd: 3.5, picked: false }))).toEqual({
      kind: 'held',
      title: copy.heldTitle,
      body: '$3.50 is waiting for you. Pick an asset and it moves to your rewards, ready to claim.',
      button: copy.heldButton,
    });
    const endsAt = '2027-01-15T12:00:00.000Z';
    const before = cashbackPickPrompt(
      rewards({ heldUsd: 0, picked: false, legacyPayoutsEndAt: endsAt }),
    );
    expect(before).toEqual({
      kind: 'cutoff',
      body: `From ${formatCutoffDate(endsAt)}, cashback is paid only in the asset you pick. Pick one now to keep getting it.`,
    });
    // Picked, no date, or a server older than the cutoff: nothing to ask.
    expect(cashbackPickPrompt(rewards({ picked: true, legacyPayoutsEndAt: endsAt }))).toBeNull();
    // Just picked, held rewards not released yet: never asked to pick again.
    expect(cashbackPickPrompt(rewards({ heldUsd: 3.5, picked: true }))).toBeNull();
    // Past the end with nothing held: the advance notice is over.
    expect(
      cashbackPickPrompt(
        rewards({
          heldUsd: 0,
          picked: false,
          legacyPayoutsEndAt: endsAt,
          legacyPayoutsEnded: true,
        }),
      ),
    ).toBeNull();
    expect(cashbackPickPrompt(rewards({ picked: false, legacyPayoutsEndAt: null }))).toBeNull();
    expect(cashbackPickPrompt(rewards())).toBeNull();
    const { heldTitle: _title, ...olderCopy } = copy;
    expect(cashbackPickPrompt(rewards({ heldUsd: 3.5, copy: olderCopy }))).toBeNull();
  });

  it('writes the cutoff date out, or nothing when it is unreadable', () => {
    // Noon on January 15 where the test runs: that date in every time zone.
    expect(formatCutoffDate(new Date(2027, 0, 15, 12).toISOString())).toBe('January 15, 2027');
    expect(formatCutoffDate('soon')).toBe('');
  });

  it('groups the history by month, with the year for another year', () => {
    const item = (id: string, earnedAt: string): CashbackAssetHistoryItem => ({
      id,
      source: 'card_cashback',
      asset: 'USD',
      label: 'USD',
      payoutToken: 'soUSD',
      usd: 1,
      tokenAmount: '1',
      status: 'ready',
      pendingReason: null,
      earnedAt,
      claimedAt: null,
      txHash: null,
      chainId: null,
    });
    const sections = groupCashbackHistory(
      [
        item('a', '2027-12-20T12:00:00.000Z'),
        item('b', '2027-12-05T12:00:00.000Z'),
        item('c', '2027-11-15T12:00:00.000Z'),
        item('d', '2026-12-15T12:00:00.000Z'),
        item('e', 'not a date'),
      ],
      new Date('2027-12-25T12:00:00.000Z'),
    );
    expect(
      sections.map(section => [section.title, section.entries.map(entry => entry.id)]),
    ).toEqual([
      ['December', ['a', 'b']],
      ['November', ['c']],
      ['December 2026', ['d']],
    ]);
  });

  it('reads a refused claim', async () => {
    const refused = await readCashbackClaimError(
      new Response(
        JSON.stringify({
          message: 'Minimum to claim is $1.00',
          code: 'CASHBACK_ASSET_CLAIM_BELOW_MINIMUM',
        }),
        { status: 400 },
      ),
    );
    expect(refused).toEqual({
      status: 400,
      code: 'CASHBACK_ASSET_CLAIM_BELOW_MINIMUM',
      message: 'Minimum to claim is $1.00',
    });
    expect(await readCashbackClaimError(new Error('offline'))).toEqual({
      status: null,
      code: null,
      message: null,
    });
  });
});

describe('fusePayoutToken', () => {
  it('names what FUSE pays, soFUSE once it pays its yield version', () => {
    expect(
      fusePayoutToken([
        { key: 'USD', payoutToken: 'soUSD' },
        { key: 'FUSE', payoutToken: 'soFUSE' },
      ]),
    ).toBe('soFUSE');
    expect(fusePayoutToken([{ key: 'FUSE', payoutToken: 'FUSE' }])).toBe('FUSE');
  });

  it('is FUSE when FUSE is not offered', () => {
    expect(fusePayoutToken([{ key: 'USD', payoutToken: 'soUSD' }])).toBe('FUSE');
    expect(fusePayoutToken([])).toBe('FUSE');
  });
});

describe('cashback formatting', () => {
  it('fills copy and drops a placeholder with no value', () => {
    expect(fillCashbackAssetCopy('{asset} cashback — {asset}', { asset: 'FUSE' })).toBe(
      'FUSE cashback — FUSE',
    );
    expect(fillCashbackAssetCopy('Claim {amount}', {})).toBe('Claim ');
    // A line an older server leaves out reads as empty instead of throwing.
    expect(fillCashbackAssetCopy(undefined as unknown as string, { amount: '$1' })).toBe('');
  });

  it('formats money, percentages, token amounts and dates', () => {
    expect(formatRewardUsd(47.3)).toBe('$47.30');
    expect(formatRewardUsd(1234.5)).toBe('$1,234.50');
    expect(formatRewardUsd(Number.NaN)).toBe('$0.00');
    expect(formatExampleUsd(9)).toBe('$9');
    expect(formatExampleUsd(9.5)).toBe('$9.50');
    expect(formatPercent(0.1)).toBe('10%');
    expect(formatPercent(7.5, false)).toBe('7.5%');
    expect(formatTokenAmount('1070', 'soFUSE')).toBe('1,070.00 soFUSE');
    expect(formatTokenAmount('0.0166', 'soAAPL')).toBe('0.0166 soAAPL');
    expect(formatTokenAmount(null, 'soBTC')).toBe('soBTC');
    expect(formatResetDate('2027-12-01T00:00:00.000Z')).toBe('Dec 1');
    expect(formatResetDate('nope')).toBe('');
    expect(formatResetDate(null)).toBe('');
  });

  it("links a claim's transfer on its chain's explorer", () => {
    expect(cashbackTxUrl(8453, '0xabc')).toBe('https://basescan.org/tx/0xabc');
    expect(cashbackTxUrl(122, '0xabc')).toMatch(/\/tx\/0xabc$/);
    expect(cashbackTxUrl(null, '0xabc')).toBeUndefined();
    expect(cashbackTxUrl(1234567, '0xabc')).toBeUndefined();
  });

  it('mixes colours', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(withAlpha('#94F27F', 1)).toBe('#94f27fff');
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

describe('cashback responses', () => {
  it('reads a refused answer whose body is not an object', async () => {
    for (const body of ['null', '"oops"', '[1]', 'not json']) {
      expect(await readCashbackClaimError(new Response(body, { status: 500 }))).toEqual({
        status: 500,
        code: null,
        message: null,
      });
      const change = await readCashbackAssetError(new Response(body, { status: 500 }));
      expect(change).toMatchObject({ status: 500, limitReached: false, resetsAt: null });
    }
  });

  it('accepts what the server sends', () => {
    expect(isCashbackAssetState(state())).toBe(true);
    expect(isCashbackAssetState({ available: false, reason: 'not-tagged' })).toBe(true);
    expect(isCashbackAssetRewardsView(rewards())).toBe(true);
    expect(isCashbackAssetRewardsView({ available: false })).toBe(true);
    const entry: CashbackAssetHistoryItem = {
      id: 'a',
      source: 'referral',
      asset: 'BTC',
      label: 'Bitcoin',
      payoutToken: 'soBTC',
      usd: 1,
      tokenAmount: null,
      status: 'pending',
      pendingReason: 'converting',
      earnedAt: '2027-12-20T12:00:00.000Z',
      claimedAt: null,
      txHash: null,
      chainId: null,
    };
    expect(isCashbackAssetHistoryPage({ entries: [entry], nextCursor: 'b' })).toBe(true);
    expect(
      isCashbackAssetClaimResult({
        claimId: 'c1',
        claimedUsd: 37.32,
        processingUsd: 0,
        failedUsd: 10,
        results: [
          {
            asset: 'USD',
            label: 'USD',
            payoutToken: 'soUSD',
            tokenAmount: '37.32',
            usd: 37.32,
            status: 'claimed',
            txHash: '0xabc',
            chainId: 8453,
          },
        ],
      }),
    ).toBe(true);
  });

  it('refuses an answer missing what the screens read', () => {
    expect(isCashbackAssetState(null)).toBe(false);
    // Rewards always paid in FUSE: optional, and a list of sources when sent.
    expect(
      isCashbackAssetState({
        ...state(),
        rules: { fuseShare: 0.1, exampleUsd: 10, fuseOnlySources: ['referral', 'ai_api_cashback'] },
      }),
    ).toBe(true);
    expect(
      isCashbackAssetState({
        ...state(),
        rules: { fuseShare: 0.1, exampleUsd: 10, fuseOnlySources: [] },
      }),
    ).toBe(true);
    expect(
      isCashbackAssetState({
        ...state(),
        rules: { fuseShare: 0.1, exampleUsd: 10, fuseOnlySources: 'referral' },
      }),
    ).toBe(false);
    expect(isCashbackAssetState({ ...state(), assets: undefined })).toBe(false);
    expect(isCashbackAssetState({ ...state(), copy: { pickerTitle: 3 } })).toBe(false);
    expect(isCashbackAssetRewardsView({ ...rewards(), readyUsd: '47.32' })).toBe(false);
    expect(isCashbackAssetRewardsView({ ...rewards(), claimable: [{ asset: 'USD' }] })).toBe(false);
    expect(isCashbackAssetHistoryPage({ entries: null, nextCursor: null })).toBe(false);
    expect(isCashbackAssetClaimResult({ claimId: 'c1', claimedUsd: 1 })).toBe(false);
  });

  it('accepts held rewards, AI API cashback and answers older than them', () => {
    const entry = {
      id: 'r1',
      source: 'ai_api_cashback',
      asset: 'FUSE',
      label: 'FUSE',
      payoutToken: 'FUSE',
      usd: 0.4,
      tokenAmount: null,
      status: 'held',
      pendingReason: null,
      earnedAt: '2026-12-01T00:00:00Z',
      claimedAt: null,
      txHash: null,
      chainId: null,
    };
    expect(isCashbackAssetHistoryPage({ entries: [entry], nextCursor: null })).toBe(true);
    expect(
      isCashbackAssetHistoryPage({ entries: [{ ...entry, status: 'lost' }], nextCursor: null }),
    ).toBe(false);
    const held = {
      ...rewards(),
      heldUsd: 0.4,
      heldCount: 1,
      picked: false,
      legacyPayoutsEndAt: '2026-12-01T00:00:00.000Z',
      legacyPayoutsEnded: true,
    };
    expect(isCashbackAssetRewardsView(held)).toBe(true);
    expect(isCashbackAssetRewardsView({ ...held, heldUsd: '0.4' })).toBe(false);
    expect(isCashbackAssetRewardsView({ ...held, legacyPayoutsEndAt: 5 })).toBe(false);
    // A server older than the cutoff sends none of it, and none of its copy.
    const {
      heldTitle: _a,
      heldBody: _b,
      heldButton: _c,
      cutoffNotice: _d,
      filterAiApi: _e,
      sourceAiApi: _f,
      statusHeld: _g,
      claimActivityTitle: _h,
      ...olderCopy
    } = copy;
    expect(isCashbackAssetRewardsView({ ...rewards(), copy: olderCopy })).toBe(true);
    expect(isCashbackAssetRewardsView({ ...rewards(), copy: { ...copy, heldTitle: 1 } })).toBe(
      false,
    );
  });

  it('refuses copy without every line, so the screens never show blanks', () => {
    expect(isCashbackAssetState({ ...state(), copy: {} })).toBe(false);
    const { claimPartialNote: _left, ...withoutOne } = copy;
    expect(isCashbackAssetRewardsView({ ...rewards(), copy: withoutOne })).toBe(false);
    expect(
      isCashbackAssetRewardsView({ ...rewards(), copy: { ...copy, rewardsTitle: null } }),
    ).toBe(false);
  });

  it('refuses amounts and statuses the screens cannot show', () => {
    const [first, ...rest] = rewards().claimable;
    const { apyPercent: _apy, ...noApy } = first;
    expect(isCashbackAssetRewardsView({ ...rewards(), claimable: [noApy, ...rest] })).toBe(false);
    expect(
      isCashbackAssetRewardsView({
        ...rewards(),
        pending: [{ ...rewards().pending[0], reason: 'holiday' }],
      }),
    ).toBe(false);
    const row = {
      asset: 'USD',
      label: 'USD',
      payoutToken: 'soUSD',
      tokenAmount: '1',
      usd: 1,
      status: 'claimed',
      txHash: null,
      chainId: null,
    };
    const claim = { claimId: 'c1', claimedUsd: 1, processingUsd: 0, failedUsd: 0 };
    expect(isCashbackAssetClaimResult({ ...claim, results: [row] })).toBe(true);
    expect(isCashbackAssetClaimResult({ ...claim, results: [{ ...row, status: 'sent' }] })).toBe(
      false,
    );
    expect(isCashbackAssetState({ ...state(), reason: 'someone' })).toBe(false);
    expect(isCashbackAssetState({ available: false })).toBe(false);
  });
});
