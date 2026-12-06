import { defineConfig } from '@playwright/test';
import meeting from './playwright.meeting-phrase.config';

export default defineConfig({
  ...meeting,
  testMatch: 'auth-session.spec.ts',
  webServer: [
    { command: 'E2E_API_PORT=5018 ../online-meeting-platform-server/node_modules/.bin/tsx ../online-meeting-platform-server/tests/e2e-server.ts', url: 'http://localhost:5018/health', reuseExistingServer: false, timeout: 60000 },
    { command: 'NEXT_PUBLIC_API_BASE_URL=http://localhost:5018/api npm run dev -- --port 3000', url: 'http://localhost:3000', reuseExistingServer: false, timeout: 90000 },
  ],
});
