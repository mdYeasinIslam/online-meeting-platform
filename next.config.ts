import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local participant templates must never enter production deployment traces.
  outputFileTracingExcludes: { "/*": ["./dataset/**/*", "**/dataset/**/*", "**/*.private.json"] },
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname:'localhost'
      }
      , {
        protocol:'https',
        hostname:"**"
      }
    ]
  }
};

export default nextConfig;
