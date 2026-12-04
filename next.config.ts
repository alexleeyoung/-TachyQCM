import type { NextConfig } from "next";

// Faculty emblems are served from the PUBLIC R2 bucket (next/image needs its host)
const emblemHost = process.env.NEXT_PUBLIC_R2_PUBLIC_URL ? new URL(process.env.NEXT_PUBLIC_R2_PUBLIC_URL) : null;

const nextConfig: NextConfig = {
  cacheComponents: true,
  images: {
    remotePatterns: emblemHost
      ? [{ protocol: emblemHost.protocol === "http:" ? "http" : "https", hostname: emblemHost.hostname }]
      : [],
  },
  partialPrefetching: true,
  experimental: {
    // Payment receipt photos go through a Server Action (4 MB max, checked on the server).
    // Vercel refuses request bodies over 4.5 MB, so don't go higher.
    serverActions: { bodySizeLimit: "4.5mb" },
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
