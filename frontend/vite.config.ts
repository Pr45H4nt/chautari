import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Backend URL — overridable so the same vite.config.ts works both natively
// (defaults to localhost) and in Docker (BACKEND_URL=http://backend:8000).
const backendURL = process.env.BACKEND_URL ?? 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    host: true,
    port: 5173,
    watch: {
      // Native FS events don't always cross the bind-mount boundary on
      // macOS/Windows hosts, so fall back to polling inside Docker.
      usePolling: process.env.CHOKIDAR_USEPOLLING === 'true',
      interval: 300,
    },
    proxy: {
      '/api': { target: backendURL, changeOrigin: true },
      '/media': { target: backendURL, changeOrigin: true },
      // Lets Staff open Django admin at the same port as the SPA.
      '/admin': { target: backendURL, changeOrigin: true },
      '/static': { target: backendURL, changeOrigin: true },
    },
  },
});
