import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    resolveAlias: {
      // Make it pop's video maker. Its many small files get started twice when
      // Turbopack joins them up, which breaks it, so its ready-made single file is used.
      mediabunny: "./node_modules/mediabunny/dist/bundles/mediabunny.min.mjs",
    },
  },
};

export default nextConfig;
