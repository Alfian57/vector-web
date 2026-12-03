import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["onnxruntime-node"],
  outputFileTracingIncludes: {
    "/api/*": [
      "./lib/server/plant-ai-worker.mjs",
      "./node_modules/onnxruntime-node/{bin,dist}/**/*",
      "./node_modules/onnxruntime-node/package.json",
      "./node_modules/onnxruntime-common/package.json",
      "./node_modules/onnxruntime-common/dist/**/*",
    ],
  },
  ...(process.env.VEKTOR_TEST_NEXT_DIST_DIR ? { distDir: process.env.VEKTOR_TEST_NEXT_DIST_DIR } : {}),
  experimental: {
    agentFeedback: true,
    // Cached Radar documents must hydrate offline without the development WebSocket.
    reactDebugChannel: false,
  },
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return ["/sw.js", "/sw-dev.js"].map((source) => ({
      source,
      headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "X-Content-Type-Options", value: "nosniff" },
      ],
    }));
  },
};

export default nextConfig;
