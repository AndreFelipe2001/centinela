import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  transpilePackages: ["@centinela/scraping-engine"],
  serverExternalPackages: [
    "@aws-sdk/client-s3",
    "amqplib",
    "crawlee",
    "cron-parser",
    "fastify",
    "playwright",
    "xlsx",
  ],
};

export default nextConfig;
