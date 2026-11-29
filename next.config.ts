import type { NextConfig } from "next";

// Browser security headers for every page and API response.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" }, // no embedding in other sites (clickjacking)
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  // the microphone is needed by this site only; camera and location are never used
  { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  // small self-contained server for the Docker image (node server.js)
  output: "standalone",
  // lets a verification build run beside `next dev` without clobbering its cache
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // phone testing through a Cloudflare quick tunnel (scripts/start-tunnel.ps1)
  allowedDevOrigins: ["*.trycloudflare.com"],
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
