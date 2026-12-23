import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative paths, so the site works under /name-maker/ and anywhere else.
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  // Both load a .wasm file that sits beside them.
  optimizeDeps: { exclude: ['harfbuzzjs', 'manifold-3d'] },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
