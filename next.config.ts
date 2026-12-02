import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

const nextConfig: NextConfig = {
  // Local participant templates must never enter production deployment traces.
  outputFileTracingExcludes: { "/*": ["./dataset/**/*", "**/dataset/**/*", "**/*.private.json"] },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com", port: "" },
      { protocol: "https", hostname: "lh3.googleusercontent.com", port: "" },
    ]
  }
};

export default function configuration(phase: string): NextConfig {
  // next typegen also loads the build phase, but does not produce deployable code.
  if (phase === PHASE_PRODUCTION_BUILD && process.argv[2] !== "typegen") {
    // NEXT_PUBLIC values are embedded at build time, not supplied by next start.
    const value = process.env.NEXT_PUBLIC_API_BASE_URL;
    let api: URL;
    try {
      if (!value || value !== value.trim()) throw new Error();
      api = new URL(value);
      const host = api.hostname.toLowerCase().replace(/\.$/, "");
      if (
        api.protocol !== "https:" || api.username || api.password ||
        api.search || api.hash || host === "localhost" ||
        host.endsWith(".localhost") || /^127\./.test(host) ||
        ["[::1]", "[::]", "0.0.0.0"].includes(host)
      ) throw new Error();
    } catch {
      throw new Error("Set NEXT_PUBLIC_API_BASE_URL to the public HTTPS API URL before the production build.");
    }
  }
  return nextConfig;
}
