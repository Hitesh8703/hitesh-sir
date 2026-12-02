import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Returning to a section within a minute shows it at once; CardLive refreshes it in the
    // background whenever something changed meanwhile, and own actions always refetch.
    staleTimes: { dynamic: 60 },
  },
  // Old links to the application form keep working.
  async redirects() {
    return [{ source: "/apply", destination: "/signup", permanent: false }];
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
