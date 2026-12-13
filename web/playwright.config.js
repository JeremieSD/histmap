import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'test/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:4173',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: [
    {
      command: 'npm run build && npm run preview',
      url: 'http://localhost:4173',
      env: { VITE_EARTH_STYLE: 'none' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      // The era styles replace only the atlas Earth (era-styles spec 2.0).
      command: 'npm run build -- --outDir dist-atlas && npx vite preview --outDir dist-atlas --port 4174 --strictPort',
      url: 'http://localhost:4174',
      env: { VITE_EARTH_STYLE: 'atlas' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      // Search through the API (mode "api": .env.api); the tests stub /api/* (search-api tests in improvements.spec.js).
      command: 'npm run build -- --mode api --outDir dist-api && npx vite preview --outDir dist-api --port 4175 --strictPort',
      url: 'http://localhost:4175',
      env: { VITE_EARTH_STYLE: 'none' },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /era\.spec\.js/, grepInvert: /@api/ },
    { name: 'atlas-eras', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4174' }, testMatch: /era\.spec\.js/ },
    { name: 'search-api', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4175' }, testMatch: /improvements\.spec\.js/, grep: /@api/ },
  ],
});
