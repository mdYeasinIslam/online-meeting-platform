import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";
export default defineConfig({
 expect:{timeout:30000},testDir:"./e2e",testMatch:"meeting-phrase.spec.ts",workers:1,timeout:120000,
 use:{baseURL:"http://localhost:3000",browserName:"chromium",headless:true,launchOptions:{executablePath:existsSync('/usr/bin/google-chrome')?'/usr/bin/google-chrome':undefined,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']}},
 webServer:[
 {command:'E2E_API_PORT=5018 DAY2_LIVEKIT=1 ../online-meeting-platform-server/node_modules/.bin/tsx e2e/helpers/meeting-api.mjs',url:'http://localhost:5018/health',reuseExistingServer:false,timeout:60000},
 {command:'NEXT_PUBLIC_API_BASE_URL=http://localhost:5018/api npm run dev -- --port 3000',url:'http://localhost:3000',reuseExistingServer:false,timeout:90000},
 ],
});
