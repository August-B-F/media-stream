import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The client talks to the media-server API. In dev, proxy /api to the backend on :3000 so the
// SPA and API share an origin (no CORS, signed URLs work in <img>/<video> unchanged).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
  build: { outDir: 'dist' },
});
