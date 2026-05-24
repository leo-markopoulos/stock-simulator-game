import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `base` is set via env so CI can override for GitHub Pages project pages.
// Locally it defaults to '/'.
export default defineConfig(({ mode }) => ({
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:8000',
      '/ws': { target: 'ws://localhost:8000', ws: true },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: mode !== 'production',
  },
}));
