import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  testMatch: ["guest-rejoin.spec.ts"],
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:3000",
    browserName: "chromium",
    headless: true,
    launchOptions: {
      executablePath: existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined,
    },
  },
  webServer: [
    {
      command: "E2E_MOCK_LIVEKIT=1 node --import ../online-meeting-platform-server/node_modules/tsx/dist/loader.mjs ../online-meeting-platform-server/tests/e2e-server.ts",
      url: "http://localhost:5000/health",
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: "NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api npm run dev -- --port 3000",
      url: "http://localhost:3000",
      reuseExistingServer: false,
      timeout: 90_000,
    },
  ],
});
