import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  timeout: 60_000,
  testDir: './e2e',
  fullyParallel: true,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5174',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile.spec.ts/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: 'npx vite --port 5174 --strictPort --bypass-lock',
    // E2E runs against the local adapter (no network, no login); the cloud path is covered by supabase/tests.
    env: { VITE_DATA_BACKEND: 'local' },
    url: 'http://localhost:5174',
    reuseExistingServer: true,
  },
})
