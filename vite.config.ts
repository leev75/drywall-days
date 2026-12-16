import { defineConfig } from 'vite';

// base './' so the built game works from any folder or private preview link
export default defineConfig({
  base: './',
  optimizeDeps: { exclude: ['@babylonjs/havok'] },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 8000,
    assetsInlineLimit: 0,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  test: { include: ['tests/unit/**/*.test.ts'] },
} as any);
