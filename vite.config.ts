import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    target: 'es2022',
    // Maps are generated for debugging but not referenced from the shipped bundles.
    sourcemap: 'hidden',
    assetsInlineLimit: 0,
  },
  server: { port: 5173 },
  // Mirror the production noindex header so tests see what Vercel serves.
  preview: { port: 4173, headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
});
