import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  // tsconfig usa `jsx: preserve` para Next; las pruebas necesitan JSX ya transformado.
  oxc: {
    jsx: { runtime: 'automatic' },
  },
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['node_modules', '.next', 'dist'],
    environment: 'node',
  },
});
