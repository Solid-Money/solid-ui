import { expect, type Page, test } from '@playwright/test';

const prices = {
  baseUrl: 'https://example.test/ai',
  available: true,
  walletMinimumUsd: 1,
  freeRequestsPerDay: 30,
  cashbackSettlementDays: 14,
  cashbackTiers: [
    { tier: 'Core', rate: 0.1, monthlyCapUsd: 50 },
    { tier: 'Ultra', rate: 0.1, monthlyCapUsd: 200 },
  ],
  models: [
    'Claude Opus',
    'GPT',
    'Gemini',
    'Free test model',
    'Z Image Turbo',
    'Unlisted Model',
  ].map((name, i) => ({
    ...(i === 4
      ? {
          serviceKind: 'image',
          unitPrices: [{ unit: 'output_images', priceUsd: 0.005 }],
          veniceUnitPrice: { unit: 'output_images', priceUsd: 0.01 },
        }
      : {}),
    id: 'model-' + i,
    name,
    provider: 'Demo',
    networkPricing: true,
    ...(i === 2 ? { openRouterMinPromptTokens: 200000 } : {}),
    sellerName: 'QA seller',
    cachedInputUsdPerMTok: i === 3 ? 0 : 0.25,
    ...(i >= 4
      ? {}
      : i === 1
        ? { veniceInputUsdPerMTok: 4, veniceOutputUsdPerMTok: 20 }
        : { openRouterInputUsdPerMTok: 4, openRouterOutputUsdPerMTok: 20 }),
    logoUrl: null,
    free: i === 3 ? true : undefined,
    inputUsdPerMTok: i === 5 ? 1 : Math.max(0, 3 - i),
    outputUsdPerMTok: i === 5 ? 5 : Math.max(0, 3 - i) * 5,
    officialInputUsdPerMTok: Math.max(0, 3 - i),
    officialOutputUsdPerMTok: Math.max(0, 3 - i) * 5,
  })),
};
const testKey = {
  id: 'a'.repeat(24),
  name: 'My laptop',
  last4: 'abcd',
  monthlyLimitUsd: 50,
  spentThisMonthUsd: 0,
  cashbackThisMonthUsd: 0,
  requestsThisMonth: 0,
  createdAt: new Date().toISOString(),
};
const secret = 'synthetic-demo-only-abcd';

async function simulate(page: Page, state: 'visitor' | 'new' | 'paused') {
  const account = { funded: false, created: state === 'paused', connected: false, attempts: 0 };
  if (state !== 'visitor') {
    await page.addInitScript(() =>
      localStorage.setItem(
        'solid-app-storage\\flash_user:flash_user',
        JSON.stringify({
          version: 0,
          state: {
            users: [
              {
                userId: 'f'.repeat(24),
                username: 'demo',
                selected: true,
                email: 'demo@example.com',
              },
            ],
          },
        }),
      ),
    );
  }
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (url.hostname === 'localhost' && !path.startsWith('/accounts/v1/ai-api'))
      return route.continue();
    const reply = (json: unknown) =>
      route.fulfill({
        json,
        headers: {
          'Access-Control-Allow-Origin': req.headers().origin || '*',
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Headers': req.headers()['access-control-request-headers'] || '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        },
      });
    if (req.method() === 'OPTIONS') return reply({});
    if (path.endsWith('/ai-api/public/pricing')) return reply(prices);
    if (path.endsWith('/ai-api'))
      return reply({
        ...prices,
        cashbackTier: 'Core',
        cashbackRate: 0.1,
        cashbackMonthlyCapUsd: 50,
        limitOptionsUsd: [25, 50, 100, 250],
        maxMonthlyLimitUsd: 1000,
        maxKeys: 10,
        keys: account.created
          ? [{ ...testKey, status: state === 'paused' ? 'paused' : 'active' }]
          : [],
        defaultModel: prices.models[0].id,
        month: {
          key: '2026-12',
          spentUsd: 0,
          cashbackUsd: state === 'paused' ? 50 : 0,
          requests: 0,
          resetsAt: '2027-01-01T00:00:00Z',
        },
        daily: [],
        topModels: [],
        cashback: { paidUsd: 0, pendingUsd: 0 },
        account: {
          paused: state === 'paused',
          pausedReason: state === 'paused' ? 'wallet_empty' : null,
        },
        billing: {
          configured: true,
          walletBalanceUsd: account.funded ? 1 : 0,
          billingTokens: ['USDC'],
          walletShort: !account.funded,
          walletShortfallUsd: account.funded ? 0 : 1,
          openChargeUsd: 0,
        },
      });
    if (path.endsWith('/ai-api/keys') && req.method() === 'POST') {
      account.attempts++;
      expect(account.funded).toBe(true);
      expect(req.postDataJSON()).toMatchObject({ name: testKey.name, monthlyLimitUsd: 50 });
      account.created = true;
      return reply({ key: testKey, secret });
    }
    if (path.endsWith('/ai-api/keys/' + testKey.id + '/first-request'))
      return reply({
        firstRequest: account.connected
          ? { model: prices.models[0].id, tokens: 1234, billedUsd: 0.02 }
          : null,
      });
    return route.abort();
  });
  return account;
}

test('public prices, free models in the list, and mobile CTA use the existing signup', async ({
  page,
}) => {
  await simulate(page, 'visitor');
  await page.goto('/ai');
  await expect(page.getByText('Top AI agents at 70% off')).toBeVisible();
  await expect(page.getByText(/cashback|% back/i)).toHaveCount(0);
  await expect(page.getByText(/lowest-priced reliable seller/)).toBeVisible();
  await expect(page.getByText('cheaper than OpenRouter').first()).toBeVisible();
  await expect(page.getByText('−25%').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /Powered by AntSeed/ })).toBeVisible();
  await page.getByText('See all prices', { exact: true }).first().click();
  const table = page.locator('#ai-models');
  await expect(table.getByRole('button', { name: /Claude Opus.*25%/ })).toBeVisible();
  await expect(table.getByRole('button', { name: /GPT.*50%/ })).toBeVisible();
  await expect(table.getByRole('button', { name: /Gemini.*75%/ })).toBeVisible();
  await expect(table.getByRole('button', { name: /Z Image Turbo.*50%/ })).toBeVisible();
  // A model with no reference price to save against stays off the table.
  await expect(table.getByText('Unlisted Model')).toHaveCount(0);
  await expect(table.getByText('Reference price')).toHaveCount(0);
  const opus = page.locator('#ai-models').getByText('Claude Opus', { exact: true });
  await opus.click();
  await expect(page.getByText('QA seller', { exact: true })).toBeVisible();
  await expect(page.getByText('$0.25', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /View all sellers/ })).toHaveAttribute(
    'href',
    /antseedstats.com/,
  );
  await opus.click();
  await expect(page.getByText('Selected seller', { exact: true })).toHaveCount(0);
  // Free models sit at the top of the same list: there is no Paid/Free switch.
  await expect(page.getByRole('tab', { name: /Free models/ })).toHaveCount(0);
  await expect(page.getByText(/30 free requests per account each day/)).toBeVisible();
  await expect(table.getByRole('button', { name: /Free.*Free.*Free/ }).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('tab', { name: /Free models/ })).toHaveCount(0);
  await expect(page.getByText(/30 requests per account each day/)).toBeVisible();
  await page.getByRole('button', { name: 'Get API key' }).click();
  await expect(page).toHaveURL(/\/signup\/email/);
});

test('mobile shows the Wallet price and expandable OpenRouter quote', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await simulate(page, 'visitor');
  await page.goto('/ai');
  await expect(page.getByText('$3.00 / $15.00', { exact: true })).toBeVisible();
  await expect(page.getByText('Venice', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Z Image Turbo.*50%.*Venice/ })).toBeVisible();
  await page.getByText('GPT', { exact: true }).click();
  await expect(page.getByText('$4.00 / $20.00', { exact: true })).toBeVisible();
  await page.getByText('Claude Opus', { exact: true }).click();
  await expect(page.getByText('OpenRouter', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('$4.00 / $20.00', { exact: true })).toBeVisible();
  await expect(page.getByText('QA seller', { exact: true })).toBeVisible();
  await expect(page.getByText('$3.00', { exact: true })).toBeVisible();
  await expect(page.getByText('$15.00', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy Claude Opus model ID' })).toBeVisible();
  await expect(page.getByRole('link', { name: /View all sellers/ })).toBeVisible();
});
test('signup return, deposit handoff, one-time reveal and first request', async ({ page }) => {
  const account = await simulate(page, 'new');
  await page.goto('/rewards/ai-api?create=1');
  await page.getByPlaceholder('My laptop').fill(testKey.name);
  await expect(page.getByText('USDC on Base', { exact: true }).first()).toBeVisible();
  await page.getByText('Add $1', { exact: true }).click();
  await expect(page.getByText('Send crypto', { exact: true }).first()).toBeVisible();
  expect(account.attempts).toBe(0);
  account.funded = true;
  await page.keyboard.press('Escape');
  await expect(page.getByPlaceholder('My laptop')).toHaveValue(testKey.name);
  await page.getByText('Create key', { exact: true }).click();
  await expect(page.getByText('Waiting for your first request')).toBeVisible();
  expect(account.attempts).toBe(1);
  expect(page.url()).not.toContain(secret);
  await expect(page.locator('.amp-block').getByText(secret, { exact: true })).toBeVisible();
  await page.getByText('Full setup guide', { exact: true }).click();
  await expect(page.getByText('Setup guide', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByText('Waiting for your first request')).toBeVisible();
  account.connected = true;
  await expect(page.getByText('Connected. Your first request arrived.')).toBeVisible();
  await page.getByText('See my usage').click();
  await expect(page.getByText('Spent this month', { exact: true }).first()).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain(
    secret,
  );
  await page.goto('/rewards/ai-api-key');
  await expect(page).toHaveURL(/\/rewards\/ai-api$/);
  await expect(page.getByText(secret)).toHaveCount(0);
});

test('signed-in visitors resume the paused dashboard', async ({ page }) => {
  await simulate(page, 'paused');
  await page.goto('/ai');
  await expect(page.getByText('Your agents are paused')).toBeVisible();
});
