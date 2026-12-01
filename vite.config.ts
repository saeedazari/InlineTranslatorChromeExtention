import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Builds the extension's HTML pages (popup + options).
 * The content script and the service worker are built separately as
 * self-contained IIFE bundles (see vite.content.config.ts / vite.background.config.ts).
 */
export default defineConfig({
  base: './',
  plugins: [react()],
  publicDir: 'public',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome116',
    sourcemap: false,
    rollupOptions: {
      input: {
        popup: 'popup.html',
        options: 'options.html',
      },
    },
  },
});
