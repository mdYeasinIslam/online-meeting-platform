/** Keep private local model loading bound to loopback, including normal npm run dev.
 * Environment-only enabling of a bare next dev does not unlock the endpoint. */
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
const require = createRequire(import.meta.url);
require("@next/env").loadEnvConfig(process.cwd(), true);
const args = process.argv.slice(2),
  local = process.env.PHRASE_LOCAL_MODEL_LOADING !== "0";
if (local) {
  for (let i = 0; i < args.length; i++) {
    if (
      ["--hostname", "-H"].includes(args[i]) &&
      !["localhost", "127.0.0.1", "::1"].includes(args[i + 1])
    )
      throw new Error("Private model mode requires a loopback hostname");
    if (
      args[i].startsWith("--hostname=") &&
      !["localhost", "127.0.0.1", "::1"].includes(args[i].split("=")[1])
    )
      throw new Error("Private model mode requires a loopback hostname");
  }
  args.push("--hostname", "localhost");
}
const child = spawn(
  process.execPath,
  [require.resolve("next/dist/bin/next"), "dev", ...args],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      PHRASE_LOCAL_MODEL_LOADING: local ? "1" : "0",
      PHRASE_LOOPBACK_BOUND: local ? "1" : "0",
      NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS: local ? "1" : "0",
      NEXT_PUBLIC_LOCAL_RECOGNITION_ASSETS: local ? "1" : "0",
    },
  },
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
