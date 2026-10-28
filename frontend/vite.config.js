import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    // Calls to /api are forwarded to the Express server so we don't hit CORS issues.
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
  // Settings for `npm test` (Vitest). jsdom gives the tests a fake browser to render into.
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
