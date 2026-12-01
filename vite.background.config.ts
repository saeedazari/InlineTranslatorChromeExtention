import { defineConfig } from 'vite';

/**
 * Service worker bundle (classic worker, single file).
 */
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'chrome116',
    sourcemap: false,
    modulePreload: false,
    rollupOptions: {
      input: 'src/background/index.ts',
      output: {
        format: 'iife',
        entryFileNames: 'background.js',
        inlineDynamicImports: true,
      },
    },
  },
});
