import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Transformers.js / ONNX Runtime Web configuration to avoid client-side errors
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      "sharp$": false,
      "onnxruntime-node$": false,
    }
    return config;
  },
};

export default nextConfig;
