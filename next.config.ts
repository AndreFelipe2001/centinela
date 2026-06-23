import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    root: process.cwd(),
  },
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
