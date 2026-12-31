/** Browser tests of the online game on this machine: npm run e2e:online. wrangler runs Cloudflare's own runtime (workerd) locally. */
import { defineConfig } from '@playwright/test';
import base from './playwright.config';
export default defineConfig({
  ...base,
  testDir: 'e2e/online',
  testIgnore: [],
  timeout: 180_000, // up to four pages drawn in software. Whole matches set their own
  workers: 1,
  use: { ...base.use, baseURL: 'http://localhost:8787', viewport: { width: 750, height: 342 } },
  webServer: {
    command: 'npm run online',
    url: 'http://localhost:8787',
    reuseExistingServer: true,
    timeout: 180_000, // up to four pages drawn in software. Whole matches set their own
  },
});
