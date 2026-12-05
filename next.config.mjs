import path from "node:path";

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.resolve(import.meta.dirname),
  serverExternalPackages: ["node:sqlite"],
  webpack: (config, { isServer }) => {
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      "@": path.resolve(import.meta.dirname, "src"),
    };

    if (isServer) {
      const prevExternals = config.externals;
      config.externals = [
        ...(Array.isArray(prevExternals) ? prevExternals : prevExternals ? [prevExternals] : []),
        ({ request }, callback) => {
          if (request === "node:sqlite") {
            return callback(null, "commonjs node:sqlite");
          }
          callback();
        },
      ];
    }
    return config;
  },
};

export default nextConfig;
