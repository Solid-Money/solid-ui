/**
 * `expo export` for web, with the release identifier baked into the bundle.
 *
 * Metro only inlines `EXPO_PUBLIC_*` variables, and Vercel's own
 * VERCEL_GIT_COMMIT_SHA is not one of them, so the value has to be resolved
 * here and put on the child process's environment before the export runs.
 *
 * Then writes the apps' device-check page (scripts/device-check-page.js). It
 * runs from here rather than from a package.json script because the native
 * fingerprint hashes package.json scripts: a new one there would make the next
 * master push build and submit new store binaries instead of an OTA update.
 */
import { spawnSync } from 'node:child_process';

import { resolveRelease } from './release.mjs';

const release = resolveRelease();
console.log(`[export:web] release ${release}`);

const result = spawnSync('npx', ['expo', 'export', '-p', 'web', '--source-maps'], {
  stdio: 'inherit',
  env: { ...process.env, EXPO_PUBLIC_SENTRY_RELEASE: release },
});

if (result.status !== 0) process.exit(result.status ?? 1);

// The AI landing page gets a small build of its own, for the same reason from here.
const landing = spawnSync('node', ['scripts/ai-landing.mjs'], { stdio: 'inherit' });
if (landing.status !== 0) process.exit(landing.status ?? 1);

const page = spawnSync('node', ['scripts/device-check-page.js'], { stdio: 'inherit' });
process.exit(page.status ?? 1);
