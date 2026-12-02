import { defineConfig } from 'vitest/config';
import { resolve } from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@betterbot/core': resolve(__dirname, '../../packages/core/src/index.ts'),
      '@betterbot/discord': resolve(__dirname, '../../packages/discord/src/index.ts'),
      '@betterbot/tagscript': resolve(__dirname, '../../packages/tagscript/src/index.ts'),
    },
  },
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['node_modules', 'dist'],
    environment: 'node',
  },
});
