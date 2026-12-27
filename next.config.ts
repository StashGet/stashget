import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Deliver live queue events without buffering them in a compression stream.
  compress: false,
  distDir: process.env.DESKTOP_DEV === "1" ? ".next-desktop" : ".next",
  experimental: {
    agentFeedback: true,
    goRoutes: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
