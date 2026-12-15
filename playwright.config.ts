import { defineConfig, devices } from '@playwright/test';

const verifyProduction = process.env.PLAYWRIGHT_VERIFY_PRODUCTION === '1';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: verifyProduction ? 'release.spec.ts' : undefined,
  grep: verifyProduction ? /serves the real release/ : undefined,
  use: { baseURL: verifyProduction ? 'https://cyber-observatory.vercel.app' : 'http://127.0.0.1:4173' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
  webServer: verifyProduction ? undefined : { command: 'npm run preview -- --host 127.0.0.1', port: 4173, reuseExistingServer: false },
});
