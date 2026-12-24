import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : 3,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
    permissions: ['clipboard-read', 'clipboard-write'],
    // GitHub's machines come with Chrome, so nothing has to be downloaded there.
    channel: process.env.CI ? 'chrome' : undefined,
    launchOptions: {
      // Without a UTF-8 language setting, Chromium cannot name Arabic downloads.
      env: { ...(process.env as Record<string, string>), LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' },
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 860 } }, testIgnore: /phone|screenshots/ },
    { name: 'phone', use: { ...devices['Pixel 7'] }, testMatch: /phone/ },
    { name: 'pictures', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 860 }, deviceScaleFactor: 2 }, testMatch: /screenshots/ },
  ],
  // Tests run against the built site, the same files that are deployed.
  webServer: { command: 'npm run preview', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
});
