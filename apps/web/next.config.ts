import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@kit-pulse/shared"],
};

export default nextConfig;
