import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // small self-contained server for the Docker image (node server.js)
  output: "standalone",
  // lets a verification build run beside `next dev` without clobbering its cache
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // phone testing through a Cloudflare quick tunnel (scripts/start-tunnel.ps1)
  allowedDevOrigins: ["*.trycloudflare.com"],
};

export default nextConfig;
