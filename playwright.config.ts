import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e', testIgnore: 'online/**', timeout: 60_000, workers: 3, fullyParallel: true, reporter: 'list',
  use: { baseURL: 'http://localhost:4173', viewport: { width: 960, height: 540 }, deviceScaleFactor: 0.25, launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
  webServer: { command: 'npm run preview -- --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
});
