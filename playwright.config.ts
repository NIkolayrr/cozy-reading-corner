import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4176';
const testBuild = 'node_modules/.cache/playwright-site';

export default defineConfig({
  testDir: './tests/browser',
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'compact', use: { browserName: 'chromium', viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: `npm run build -- --outDir ${testBuild} && npm run preview -- --outDir ${testBuild} --host 127.0.0.1 --port 4176 --strictPort --bypass-lock`,
    env: { VITE_FIREBASE_EMULATORS: 'true', VITE_FIREBASE_API_KEY: 'test-firebase-browser-key' },
    url: baseURL,
    reuseExistingServer: false,
  },
});
