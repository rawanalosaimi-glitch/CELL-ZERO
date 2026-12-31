import { defineConfig } from 'vitest/config';
// `--mode online` builds the copy that the online server hosts. Only that copy offers duels between two people.
export default defineConfig(({ mode }) => ({
  base: './',
  define: { 'import.meta.env.VITE_ONLINE': JSON.stringify(mode === 'online' ? '1' : '') },
  build: { target: 'es2022', assetsInlineLimit: 1e6, chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
}));
