import path from 'node:path';
import { defineConfig } from 'vitest/config';

/** Runs server code (lib/**) from the command line with vite-node: Next-only modules are stubbed. */
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '..'),
      'server-only': path.resolve(__dirname, 'stubs/empty.ts'),
      'next/cache': path.resolve(__dirname, 'stubs/next-cache.ts'),
    },
  },
});
