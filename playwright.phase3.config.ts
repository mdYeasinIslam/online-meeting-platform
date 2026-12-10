import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e", testMatch: ["phase3-*.spec.ts", "auth-session.spec.ts", "meeting-flow.spec.ts", "phrase-demo.spec.ts"], workers: 1, timeout: 45000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://localhost:3000", browserName: "chromium", headless: true,
    trace: "off", screenshot: "off", video: "off",
    launchOptions: { executablePath: existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined },
  },
  webServer: [
    { command: "node --import ../online-meeting-platform-server/node_modules/tsx/dist/loader.mjs ../online-meeting-platform-server/tests/phase3-browser-server.ts", url: "http://127.0.0.1:5018/health", reuseExistingServer: false, timeout: 60000 },
    { command: "NEXT_PUBLIC_API_BASE_URL=http://localhost:5018/api npm run dev -- --port 3000", url: "http://localhost:3000", reuseExistingServer: false, timeout: 90000 },
  ],
});
