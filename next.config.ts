import type { NextConfig } from "next";

const desktopExport = process.env.DESKTOP_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(desktopExport && {
    output: "export" as const,
    trailingSlash: true,
    images: { unoptimized: true },
  }),
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: !desktopExport,
  partialPrefetching: !desktopExport,
  // Compile Tailwind ahead of the export to avoid a separate loader worker.
  turbopack: desktopExport
    ? { resolveAlias: { "./globals.css": "./app/desktop.generated.css" } }
    : {
        rules: {
          "*.css": {
            loaders: ["@tailwindcss/turbopack"],
            as: "*.css",
          },
        },
      },
};

export default nextConfig;
