import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';

const here = dirname(fileURLToPath(import.meta.url));
const rootPackage = JSON.parse(readFileSync(resolve(here, '..', '..', 'package.json'), 'utf8')) as {
  version?: string;
};

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  env: {
    NEXT_PUBLIC_APP_VERSION: rootPackage.version ?? '0.0.0',
  },
  // El servidor standalone debe incluir los archivos del monorepo completo.
  outputFileTracingRoot: resolve(here, '..', '..'),
  serverExternalPackages: ['@prisma/client', '@napi-rs/canvas'],
  experimental: {
    optimizePackageImports: ['@betterbot/ui'],
  },
};

export default config;
