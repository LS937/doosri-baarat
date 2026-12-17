import type { NextConfig } from "next";

// cacheComponents and partialPrefetching stay off: the Amplify docs recommend
// removing them, and our pages poll for live data instead of caching it.
const nextConfig: NextConfig = {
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
