import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const here = dirname(fileURLToPath(import.meta.url));

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  // El servidor standalone debe incluir los archivos del monorepo completo.
  outputFileTracingRoot: resolve(here, '..', '..'),
  serverExternalPackages: ['@prisma/client', '@napi-rs/canvas'],
  experimental: {
    optimizePackageImports: ['@betterbot/ui'],
  },
};

export default config;
