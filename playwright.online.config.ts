/**
 * Browser tests of the online game: npm run e2e:online. Without CZ_URL they use wrangler, which runs Cloudflare's own
 * runtime (workerd) on this machine. With CZ_URL they play on that deployment.
 */
import { defineConfig } from '@playwright/test';
import base from './playwright.config';

const site = process.env.CZ_URL;
export default defineConfig({
  ...base,
  testDir: 'e2e/online',
  testIgnore: [],
  timeout: 180_000, // up to four pages drawn in software. Whole matches set their own
  workers: 1,
  use: { ...base.use, baseURL: site || 'http://localhost:8787', viewport: { width: 750, height: 342 } },
  webServer: site
    ? undefined
    : {
        command: 'npm run online',
        url: 'http://localhost:8787',
        reuseExistingServer: true,
        timeout: 180_000, // up to four pages drawn in software. Whole matches set their own
      },
});
