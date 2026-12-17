import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const api = `http://127.0.0.1:${process.env.API_PORT ?? 43124}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: '127.0.0.1', port: 43123, strictPort: true, proxy: { '/api': { target: api, changeOrigin: false, xfwd: true } } },
  preview: { host: '127.0.0.1', port: 43123, strictPort: true, proxy: { '/api': { target: api, xfwd: true } } },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: { output: { manualChunks: (id: string) => (id.includes('node_modules/recharts') || id.includes('node_modules/d3-') || id.includes('node_modules/victory-vendor') ? 'charts' : undefined) } },
  },
});
