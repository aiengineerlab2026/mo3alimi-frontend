import { defineConfig, devices } from '@playwright/test';

const port = 3100;

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${port}`, trace: 'retain-on-failure' },
  // PW_CHANNEL=chrome uses the installed Chrome (e.g. on macOS versions Playwright's bundled Chromium no longer supports).
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL } }],
  // Runs the production build; run `npm run build` first.
  webServer: { command: `npm run start -- --port ${port}`, port, reuseExistingServer: !process.env.CI },
});
