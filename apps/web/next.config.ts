import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  serverExternalPackages: ['@prisma/client', '@napi-rs/canvas'],
  experimental: {
    optimizePackageImports: ['@betterbot/ui'],
  },
};

export default config;
