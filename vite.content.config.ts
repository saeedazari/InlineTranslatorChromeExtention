import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Content script bundle.
 *
 * Chrome injects content scripts as classic scripts, so this bundle must be a
 * single, self-contained IIFE with no code-splitting and no ESM imports.
 */
export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'chrome116',
    sourcemap: false,
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      input: 'src/content/index.ts',
      output: {
        format: 'iife',
        entryFileNames: 'content.js',
        assetFileNames: 'assets/[name]-[hash][extname]',
        inlineDynamicImports: true,
      },
    },
  },
});
