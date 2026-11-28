import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const localSystemChromeAvailable =
  !process.env.CI &&
  process.platform === 'win32' &&
  existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(localSystemChromeAvailable ? { channel: 'chrome' as const } : {}),
      },
    },
  ],
});
