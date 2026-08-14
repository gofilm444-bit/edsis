import type { NextConfig } from "next";
import path from "node:path";

if (!process.env.NEXT_PUBLIC_API_URL) {
  process.loadEnvFile(path.resolve(process.cwd(), "../../.env"));
}

const nextConfig: NextConfig = {
  transpilePackages: ["@edsis/ui", "@edsis/types", "@edsis/validation"]
};

export default nextConfig;
