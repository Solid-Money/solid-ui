import { defineConfig } from '@playwright/test';

// Never load a saved Solid session or fall back to production when running in CI.
const port = Number(process.env.AI_PAGE_PORT ?? 8081);
export default defineConfig({
  testDir: './ai-page',
  timeout: 60000,
  expect: { timeout: 15000 },
  use: {
    baseURL: 'http://localhost:' + port,
    viewport: { width: 1440, height: 900 },
    contextOptions: { reducedMotion: 'reduce' },
    serviceWorkers: 'block',
  },
});
