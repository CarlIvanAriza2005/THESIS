import { defineConfig } from '@playwright/test';
import { CONSENT_ORIGIN } from './tests/support/research-consent-fixture.js';

export default defineConfig({
  testDir: './tests',
  testMatch: 'research-consent.spec.js',
  outputDir: './test-results/consent-browser',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60000,
  use: {
    baseURL: CONSENT_ORIGIN,
    browserName: 'chromium',
    channel: 'msedge',
    headless: true,
    viewport: { width: 1440, height: 960 },
    trace: 'retain-on-failure',
  },
  reporter: 'list',
  webServer: [
    {
      command: 'node tests/support/research-consent-server.js',
      url: 'http://127.0.0.1:3187/health',
      reuseExistingServer: false,
      timeout: 60000,
    },
    {
      command: 'node tests/support/research-consent-preview.js',
      url: CONSENT_ORIGIN,
      reuseExistingServer: false,
      timeout: 60000,
    },
  ],
});
