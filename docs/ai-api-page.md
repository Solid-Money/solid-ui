# Solid AI page

[Current Figma section](https://www.figma.com/design/5c8C0djno8xYoQkUdOh8Ng/Solid?node-id=33175-21866) · [Setup reminder](https://www.figma.com/design/5c8C0djno8xYoQkUdOh8Ng/Solid?node-id=33158-22836)

## Entry points

- `/ai` reads public pricing without credentials. Model availability, list prices, fees, tier rates, cashback caps and settlement days come from Accounts. The example compares 1M input and 1M output tokens. The paid table sorts by the combined price for those amounts.
- Get API key takes new visitors to the existing signup. Completing signup returns them to `/rewards/ai-api?create=1`. The query opens the sheet once for a first key. Creating a key still requires confirmation and the normal Wallet authorization. There is no new KYC step.
- Signed-in visitors get the protected overview. Users with keys see their dashboard. Funding uses the Wallet shortfall supplied by Accounts, including outstanding usage. The default headroom is $1. A deposit alone never creates a key.
- The new key appears once on `/rewards/ai-api-key`. Only the key ID is used for authenticated first-request polling. The response contains the model, token count and billed USD, with no prompt content. The setup guide and the reminder link use `/rewards/ai-api-setup`.
- The mobile model cards include the work from [solid-ui #2971](https://github.com/Solid-Money/solid-ui/pull/2971). Check for overlap if that PR lands first. The playground remains out of scope.

## Open page with card payments

`/ai` and `/rewards/ai-api` are paid from the Wallet and never mention card. `/ai-api-2` is a copy of the page that sells a key with no Solid account: an email, a card on Stripe's page, a key. Web only. It never mentions USDC, the Wallet or cashback, and it looks the same whoever is signed in.

- It offers a purchase only while `GET /accounts/v1/ai-api/guest/offer` says so, which needs a live Stripe key on Accounts. Any email can buy; there is no team-only mode for card. To stop sales, set `AI_API_COHORT_ONLY=true` on Accounts, which also limits the Wallet-paid AI API to the team, or use the admin "AI API on" switch, which turns off the whole AI API.
- `inviteOnly` in that answer comes only from Accounts versions before solid-backend #2598, which limited buying to listed emails.
- The browser that pays keeps a claim token in local storage, by Stripe session ID. Stripe returns to `/ai-api-2?session_id=…`, where the token gets the key. A reload shows the same key until the buyer says they saved it.
- `/ai-key`, its first address, shows the same page. Keep it for payment pages and emailed links made before the move.
- "Manage your key" checks a pasted key's balance, adds credits to it, or emails a link that replaces a lost key.
- The link is `/ai-api-2#replace=<token>`. `lib/aiKeyLink.ts` takes the token out of the URL as it is imported, before the router and analytics read it. Keep it the first import in `index.js`.

## Open page with the key first

[Figma](https://www.figma.com/design/5c8C0djno8xYoQkUdOh8Ng/Solid?node-id=33490-25498). `/ai-api-3` (and `/ai2`, the same page) is the landing page with the order turned round: an email, a link sent to it, and then the key in its workspace, where it is topped up. No password, passkey or Solid Wallet. Web only. `/ai`, `/ai-api-2` and `/rewards/ai-api` don't change.

| Page                  | What it does                                                           |
| --------------------- | ---------------------------------------------------------------------- |
| `/ai-api-3/account`   | Between "Get API key" and the key: an email, and the link sent to it   |
| `/ai-api-3/dashboard` | Overview: copy the key, a guide per app, top up                        |
| `/ai-api-3/keys`      | More keys on the same balance, each with an optional monthly limit     |
| `/ai-api-3/usage`     | Balance, this month's spending, payments with their receipts           |
| `/ai-api-3/chat`      | Chat with any text model, paid from the balance like any other request |
| `/ai-api-3/connect`   | Gives a coding agent a key of its own, from the code it shows          |
| `/ai-api-3/authorize` | The consent step of the ChatGPT or Claude connector                    |

- The gateway refuses a key, free models included, until its balance reaches the minimum.
- The key is kept in this browser's local storage (`lib/aiKeyBrowser.ts`). Holding it is being signed in; it opens only its own credits. "Log out" deletes it and the chats here, and another link opens the account again.
- That first key manages the others. A key made on the keys page only makes requests: every `/guest` read or change refuses it, so one that leaks from a project can't lift its own limit. Accounts never returns a key again after making it.
- A lost key is replaced from an emailed link, `/ai-api-3#replace=<token>`, as on `/ai-api-2`. That revokes every key of the account. A key neither saved to an account nor paid for has no email and can't be recovered.
- Chats are in local storage only (`lib/aiChat.ts`), the newest 50. The browser calls the gateway with the user's key. The cost shown is worked out from the reported tokens and the page's prices, so it says "About". A question asked with too little balance is kept and sent once the balance is there.
- Images in an answer are shown as links, never loaded: an image address written by a model could carry the chat to someone else's server.

- The logo, "Models and prices", Back on the email step and a browser without a key all lead to `/ai3` (`path.AI_KEY_LANDING`). It is not a route of the app, so it is loaded with a link or `leaveForAiLanding`, never the router. Metro alone has no such page.

### Logging in by email

- `POST /accounts/v1/ai-api/guest/login-link` emails `/ai-api-3/account#login=<token>`. It works once, for 15 minutes. `lib/aiKeyLink.ts` takes the token out of the URL before the router and analytics read it.
- `POST …/guest/login` trades the token for the account's key, made with the account the first time and the same one after that. An expired link answers 410 with the email, so a new one is a press away.
- The page only stores the key. One `<Redirect>`, in `app/ai-api-3/account.tsx`, moves on once the browser holds a key whose account is logged in, in this tab or another. Don't add a second way out: two at once is how sign-ups used to end on the home page.
- A key this browser made before accounts existed goes into the new account (`POST …/existing-key`) if it was paid for with the same email, or never paid for. Otherwise it is left alone and can be added from the account menu, until the account has a balance of its own. Adding one stops the key the account had.
- A key with neither an account nor an email (`needsAiLogin`) has to log in before it is topped up. One already paid for by card is let be.
- On a phone with the Solid app, these links belong to the browser: `apple-app-site-association` excludes them, and `app/+native-intent.tsx` hands on any that still open the app.

### Connecting an agent

The `/ai3` card "Keep your agent. Cut your costs." gives a prompt to paste into a coding agent, or a connector URL for ChatGPT or Claude. Its rows, words and URLs come from `GET /accounts/v1/ai-api/public/agent`. With `enabled` false, or no answer, the section, its nav item and the hero link are not shown. Copy sends `ai_key_agent_prompt_copied` with the agent.

- `/ai-api-3/connect?code=ABCD-EFGH`: the agent opens this page to sign in. The account in this browser approves or denies it, with a monthly limit for the agent's key (`…/guest/agent/sign-ins/:code`). The agent fetches the key itself, never through the page. The code can also be typed in.
- `/ai-api-3/authorize?<OAuth query>`: the connector's consent. `…/guest/connector/describe` names the app, and `…/guest/connector/decide` gives back the address to return to, whether allowed or not.
- Both ask for the email login first without a key in this browser, and carry on when the key arrives from the link's tab. Below the minimum they offer the usual top up. A card payment started there comes back to the same page, not the dashboard (`lib/aiAgentSignIn.ts`).

### Topping up

`components/AiApi/keyFirst/topUp/TopUpSheet.tsx` is one popup for every way to pay. `methods` in `GET …/guest/offer` says which are on. Without it, only the card is offered.

| Way           | How it is paid                                                            |
| ------------- | ------------------------------------------------------------------------- |
| Card          | `POST …/guest/checkout` with `page: 'ai-api-3'`, on Stripe's page         |
| Crypto        | Sent to the account's own rhino.fi address, by hand or a connected wallet |
| Solid balance | USDC on Base from the user's Solid account to that same address           |
| Cash App      | A Lightning invoice paid into the same balance. Only offered in the US    |

- Stripe returns to `/ai-api-3?credits=…`, which passes it on to the workspace. There the overview is polled until `purchasedUsd` has risen by what was bought.
- Everything else is one kind of payment: `GET …/guest/crypto/deposits` is polled from the moment an address is shown (`useAiKeyDeposits`), on any page of the workspace and after a reload, for three hours. The credits are what arrives after the network fee. Accounts also emails the user when they are added.
- Accounts turns crypto on with `AI_API_CRYPTO_TOP_UPS_ENABLED` and Cash App with `AI_API_CASH_APP_TOP_UPS_ENABLED`.
- Logging in to Solid from the popup mounts the whole app again. `solidLoginReturn` in `PayFromSolid.tsx` opens the popup where it was.
- thirdweb's list of wallets is a dialog of its own, and would close ours if it opened on top. The popup is hidden while it is open.

### PostHog

`lib/posthog.ts` sends events for `/ai-api-3`, `/ai2`, `/ai3`, `/ai4`, sign-in and the pages behind the key to PostHog as well as Amplitude and GTM. No other page is sent.

- Production sends to Solid's project, in the US region: its token, public by design, is in `lib/config.ts`. Other builds send nothing unless `EXPO_PUBLIC_POSTHOG_KEY` holds a token, which also replaces the built-in one. A project in the EU also needs `EXPO_PUBLIC_POSTHOG_HOST=https://eu.i.posthog.com`. PostHog answers "Ok" to a wrong token or region, so check that events arrive.
- The funnel: `$pageview` on `/ai-api-3`, `ai_api_get_key_pressed`, `ai_key_login_link_sent`, `ai_key_logged_in` (`new_account` says whether it made the account and its key), `ai_key_top_up_pressed`, `ai_key_checkout_opened` (or `ai_key_crypto_address_shown`), `ai_key_ready`. The last is the payment landing, as the browser sees it. A log-in link opened in another browser counts as another visitor.
- It calls PostHog's capture API and doesn't use its SDK, so there is no autocapture, heatmap or session replay. Those would record the keys and chats on the page.
- Only the properties named in the file are sent, so add a new one there. A browser has a random ID until it logs in to Solid, then that account's ID. Logging in with an emailed link doesn't change it. No email, username or wallet address is sent.

## Network pricing

Set `AI_API_ANTSEED_PARITY=true` on Accounts to opt into the new offer. Deploy all replicas consistently and refresh any cached pricing responses. With the flag off, existing model pricing and cashback rules remain in force.

- Configure both `AI_API_UPSTREAM_API_KEY` and a zero-budget `AI_API_UPSTREAM_FREE_API_KEY`. Accounts refreshes the two gateway catalogs on demand every 30 seconds. Failed lookups halt routing. Verify the real gateway returns peer health, performance, service IDs and effective reputation before enabling this in production.
- Require model reputation of at least 60, healthy status checked in the past 15 minutes, and at least 95% success once 10 requests are reported. Exclude staking-only offers. Respect existing model pins and rate ceilings. Free-only models stay free. Rank qualifying sellers by the cost of 1M input and 1M output tokens combined, using cache costs to break ties. Different token mixes can have a different cheapest seller.
- Route to the selected peer and service and meter all token categories at that quote. A seller pin cannot lock the upstream invoice if the seller reprices. A 429 or 5xx excludes that seller for one minute on the current process. Never replay the request automatically.
- Keys record per-model rate ceilings at creation or first use for existing keys and new models. Lower rates tighten the ceiling. An increase in any category returns HTTP 409 with `seller_price_changed` before sending a request. Review current prices before issuing a replacement key. Recorded ceilings continue to apply after rollback.
- The flag sets 10% cashback on new charges across tiers. Existing dollar caps and settlement timing remain in force. Effective prices assume sufficient remaining cap. The Wallet pays the full rate first. When the cap is exhausted the page shows full charges only.
- OpenRouter's public model catalog is cached for 15 minutes. Exact ID mappings are in Accounts `utils/ai-api-comparison.ts`. Missing benchmarks show a dash. Input savings use the unadjusted Wallet rate divided by the OpenRouter input rate. A comparison outage never changes charges.
- Remove the flag on all replicas to restore configured markup and tier rates. No stored price or tier settings are rewritten.

## Rollout

1. Deploy the matching Accounts changes first. Confirm public pricing returns `walletMinimumUsd` and `freeRequestsPerDay`, and the authenticated owner can read `GET /accounts/v1/ai-api/keys/:id/first-request`. The new Mongo fields are optional. The reminder worker uses a sparse index on `aiApiKeys.reminderDueAt`. No backfill is needed.
2. Deploy the UI including the public email assets. Check a direct load of `https://app.solid.xyz/ai`, the signed-in dashboard, a first request with a test account, and the email setup link. Check the browser title, canonical URL and social preview on the static export.
3. Decide the free quota and whether to enable reminders. Set the same flags on all Accounts replicas. Leaving both at their defaults preserves current behavior.

| Accounts setting               | Default | Behavior when enabled                                                                                                                                                                                                                                                                                         |
| ------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AI_API_FREE_REQUESTS_PER_DAY` | `0`     | Positive integer per user across all keys. Free generation attempts consume a slot just before relay, including failed relays. Token counting and paid models are excluded. Resets at 00:00 UTC. Exhaustion returns HTTP 429 with Retry-After.                                                                |
| `AI_API_KEY_REMINDER_ENABLED`  | `false` | Only new keys created while enabled are scheduled. A five-minute worker checks for an active, unused key and an eligible user with marketing consent 24–48 hours after creation. It claims at most one handoff per key and skips retries after ambiguous email delivery. Disabling the flag stops the worker. |

## Optional marketing redirect

The marketing domain is managed separately. After verifying the app, add the following single redirect on the marketing domain if it should replace Webflow’s current AI page. Keep the existing page available for rollback. The rule preserves campaign parameters and cannot match the destination host.

```json
{
  "action": "redirect",
  "expression": "(http.host in {\"www.solid.xyz\" \"solid.xyz\"} and http.request.uri.path in {\"/ai\" \"/ai/\"})",
  "action_parameters": {
    "from_value": {
      "status_code": 302,
      "target_url": { "value": "https://app.solid.xyz/ai" },
      "preserve_query_string": true
    }
  }
}
```

## Local regression checks

Run the UI tests in this checkout. The isolated Playwright config expects a running local web build on port 8081 by default. Set `AI_PAGE_PORT` to change it. It uses a synthetic account and mocks API responses. It does not require a saved browser session, a passkey, a live key, or a deposit.

```sh
npx tsc --noEmit
npx jest --runInBand --testPathPattern='AiApi|aiApi|invite-link-preview'
npx playwright test -c playwright/ai-page.config.ts
```

Run the following in solid-backend with MongoDB Memory Server available.

```sh
pnpm exec tsc --noEmit -p apps/flash-accounts-service/tsconfig.app.json
pnpm exec jest --runInBand --testPathPatterns='src/ai-api/'
```

## Local preview with live public pricing

Use a fresh web export, without the demo injector. For example, from the project root with Node 22 and dependencies installed:

```sh
EXPO_PUBLIC_ENVIRONMENT=production EXPO_PUBLIC_AI_LIVE_HANDOFF=true EXPO_PUBLIC_FLASH_API_BASE_URL='' EXPO_PUBLIC_BASE_URL=http://localhost:8100 EXPO_PUBLIC_LOCAL_REWARDS_PREVIEW=false SENTRY_DISABLE_AUTO_UPLOAD=true node_modules/.bin/expo export --clear --platform web --output-dir /tmp/solid-live-public
cp -R assets/images/ai-api /tmp/solid-live-public/assets/images/
node scripts/ai-live-preview.mjs /tmp/solid-live-public
```

Open http://localhost:8100/ai. The loopback server fetches only the public Solid catalog. Missing OpenRouter comparisons use exact ID aliases from the Accounts comparison utility in scripts/ai-openrouter-ids.json. No Solid charge or tier settings are overridden. The public page uses Core benefits. The login, setup and key buttons navigate to the production Solid domain, where normal account protections and tier settings apply. This does not test the redesigned protected pages with a live session.

Expand a model to copy its ID, check the selected seller and see the Wallet rates before cashback. The seller link opens AntSeed’s model page or a network search for an unfamiliar ID. Only the Solid catalog determines which models are free and what users pay.

## Setup guides

The workspace's guides start each app on the model the help center's setup article names (`FIRST_MODEL` and `FIRST_CODEX_MODEL` in `aiApiSnippets.ts`), or on the first paid chat model if that one is gone from the list. Change the article and the constants together.

## The landing page's own build

On the web, `/ai-api-3` and `/ai2` (the same page) are not served from the app's bundle, which is several megabytes. `scripts/ai-landing.mjs` runs after the export and replaces both with a page of about 180 KB, drawn into the HTML ahead of time.

- It is the same code: `app/ai-api-3.tsx` and its components, on plain HTML stand-ins for React Native in `web/ai-landing/shims`. Change the components as usual and both follow. If one starts to use something the stand-ins lack, the build fails and names it.
- The app opens on the same address for what only it does: coming back from Stripe (`?credits=`), an emailed key link (`#replace=`) and finding a key (`?view=find`). Everything behind the key is the app.
- After the page has loaded, it fetches the app's files in the background, so that "Get API key" opens fast. Not with data saver on, or on 2G and 3G.
- `web/ai-landing/tracking.ts` sends the page view and the button press to Amplitude, GTM and PostHog, and stores the ad attribution where the app reads it. It does not record session replays.
- To try it: `npx expo export -p web`, copy `assets` into `dist`, then `node scripts/ai-landing.mjs` and `npm run serve:web`.

### Open model comparison at `/ai3`

[The v5 design](https://www.figma.com/design/5c8C0djno8xYoQkUdOh8Ng/Solid?node-id=33533-30485) has its own HTML, stylesheet and client in `web/ai-landing/savings`. The same web export step writes `dist/ai3.html`. Open the exported site with clean URLs to compare it with `/ai2`. Metro alone does not generate this document.

Get API key and Sign in open the same email login at `/ai-api-3/account` as on `/ai2`. Browsers that already have a key open the existing dashboard. Checkout and email links keep their existing destinations. The page view path identifies the variant. Get API key sends `ai_api_get_key_pressed` with `source: ai3` only when it opens email login. Opening the dashboard with a stored key skips that event.

[Accounts added the public pricing endpoint in #2314](https://github.com/Solid-Money/solid-backend/pull/2314). Its [pricing service](https://github.com/Solid-Money/solid-backend/blob/64b4c52cc7c5cf341efd1cbb758c0d780ef582f1/apps/flash-accounts-service/src/ai-api/services/ai-api-public-pricing.service.ts#L64-L74) sets `updatedAt` to the ISO timestamp when it builds the response. The page uses that timestamp to expire offers after 24 hours, even in an idle tab. A response without a valid timestamp hides the comparisons until the next successful refresh.

`prices.ts` groups the current Solid catalog by model family and keeps the full model IDs, including publisher prefixes. The page uses the same AntSeed usage ranking as `/ai2` when available. It features one model per family, preferring savings on both input and the combined workload. It compares four uncached input tokens and one output token using each version's own Solid and OpenRouter rates. Each row represents the full selected spend. The headline, highlights and setup example use the open models. The calculator lists these first, followed by Claude and GPT. For each of those two families it uses the setup guide’s default when comparable or the first ranked comparable chat model in that family. These are API rates and exclude subscriptions. Missing reference prices, prompt tiers and catalogs over a day old are excluded. A higher Solid cost stays visible.

The [models and prices dialog](/ai3#models) opens from the calculator or navigation. It includes every current Solid offer and shares the calculator’s spend selection, 60-second pricing query and 4-to-1 token ratio. Each comparable offer names its benchmark. Text comparisons use OpenRouter or Venice. Media comparisons require a matching live unit rate. Free, tiered and unpriced comparisons do not show estimated savings. The AntSeed section explains provider selection inline. Both it and the FAQ describe the service independently of the featured models.

### Agent landing page at `/ai4`

The web export writes [the agent landing page](/ai4) alongside `/ai3`. It shares the live catalog, freshness checks, AntSeed ranking and email/account handoff. The calculator and searchable catalog share a model type. Counts include every current offer in each type. Text comparisons use OpenRouter. Media estimates use starting prices per image, second of video or million input characters. Rates with incompatible units stay in the catalog.

**Copy agent prompt** copies one instruction with the current origin and [the public setup guide](/ai4/skill.md). The preview stays on the page. The URL contains no API key or tracking parameters. A local preview URL is only reachable from the same machine.

#### Headline by ad

The `ad` in a Google ad's address picks the headline, the line under it, and which model leads the highlights and the calculator. `web/ai-landing/agents/topic.ts` has the list.

| `ad`                   | Headline                        |
| ---------------------- | ------------------------------- |
| `g_claude`             | Claude Opus 5.6 for N% less.    |
| `g_gpt`                | GPT 6.1 Sol for N% less.        |
| `g_open`               | Save up to N% on open models.   |
| anything else, or none | Save up to N% on AI agent runs. |

Names and numbers come from the live prices. If the ad's model is gone, or doesn't cost less than on OpenRouter, the headline names only the family, without a saving. When an ad starts to name another model, change its ID in `topic.ts`. The server and the browser both read `ad`, so the headline doesn't change while the page loads.

#### Button text test

The main button's text on `/ai4` can come from Firebase Remote Config, for a Firebase A/B test on visitors from Google Ads. `lib/aiFirebaseClient.ts` has all of it.

- Parameter: `ai4_cta_text`. When it is empty, missing, or takes over 2.5 seconds, the button says "Get API key". A late answer isn't activated, so that visitor doesn't join the test.
- Custom signals, set before fetching: `lp` is `ai4_ads` when the address has `gclid` or `ad`, and `ad` is the value of `?ad=`. A later visit without either keeps the earlier signals, so a returning visitor sees the same text.
- Firebase Analytics events, in production only: `ai_cta_click`, `ai_key_created` (a new account's key, or an extra key) and `ai_topup` (a payment that has landed, by card or crypto).
- Firebase shares its Analytics property and `dataLayer` with GTM, and sends no page views. On a separate queue, GTM's page views inside the app go missing.
- The Google Ads "Get API key click" conversion fires on the `get_api_key_click` event in `dataLayer`, whatever the button says. Avoid "Get started" in the text: a GTM trigger for another pixel looks for those words.

The $5 first top-up banner, details, FAQ and closing offer appear only when the guest offer API advertises `firstTopUpBonus` with `bonusUsd: 5`, `minimumUsd: 25` and an available $25 top-up. The payment service determines eligibility and awards credit. Savings estimates exclude the promotion.
