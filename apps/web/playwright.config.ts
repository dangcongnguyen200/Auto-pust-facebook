import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000',
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  // Run tests in files under testDir in parallel
  fullyParallel: true,
  // Failed test fast fail,
  // show the project name and the test that failed,
  // and provide links to the source and snapshot,
  // when running with a reporter that supports it,
  // and allows test to run in a project,
  // such as a Chrome extension.
  // To use this feature, add a project for each browser,
  // or run with `npx playwright test --project=chromium`.
  // To use this feature, add a project for each browser,
  // or run with `npx playwright test --project=chromium`.
  // To use this feature, add a project for each browser,
  // or run with `npx playwright test --project=firefox`.
  // To use this feature, add a project for each browser,
  // or run with `npx playwright test --project=webkit`.
  // Semaphore allows running tests across multiple workers
  // while only running each test once,
  // this is useful for large test suites.
  // To use this feature, add a project for each browser,
  // or run with `npx playwright test --project=chromium`.
  // To use this feature, add a project for each browser,
  // or run with `npx playwright test --project=firefox`.
  // To use this feature, add a project for each browser,
  // or run with `npx playwright test --project=webkit`.
  // To use this feature, add a project for each browser,
  // or run with `npx playwright test --project=chrome`.
  // To use this feature, add a project for each browser,
  // or run with `npx playwright test --project=edge`.
  semaphore: 5,
  // Output configuration
  reporter: [
    ['html'],
    ['list'],
  ],
  // Configure projects for major browsers
  projects: [
    {
      name: 'Chromium',
      use: {
        ...devices['Desktop Chrome'],
        screenshot: 'only-on-failure',
        trace: 'on-first-retry',
      },
    },
    {
      name: 'Firefox',
      use: {
        ...devices['Desktop Firefox'],
        screenshot: 'only-on-failure',
        trace: 'on-first-retry',
      },
    },
    {
      name: 'WebKit',
      use: {
        ...devices['Desktop Safari'],
        screenshot: 'only-on-failure',
        trace: 'on-first-retry',
      },
    },
  ],
});