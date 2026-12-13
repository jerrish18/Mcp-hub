import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: 'http://127.0.0.1:43861',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: 'node server.ts',
    env: { NODE_ENV: 'production', PORT: '43861', AUTH_SESSION_SECRET: '' },
    url: 'http://127.0.0.1:43861/api/health',
  },
});
