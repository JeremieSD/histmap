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
  ],
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /era\.spec\.js/ },
    { name: 'atlas-eras', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4174' }, testMatch: /era\.spec\.js/ },
  ],
});
